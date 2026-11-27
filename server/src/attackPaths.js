// Attack-path engine (Milestone 3).
//
// Searches the digital twin for step-by-step routes from the attacker's entry point to the critical assets.
// Every step is gated by a vulnerability (or by stolen credentials), so removing a vuln removes the
// steps that depend on it. That is what the Stage 2 what-if simulation will build on.
//
// State model (a "state" is something the attacker holds):
//   h:<host>:user    code execution on a host, unprivileged
//   h:<host>:admin   admin/root on a host
//   i:<user>@<host>  credentials of a user, stolen on <host> (can only be replayed from that host)
//
// Step rules (D-006 edge types, D-007 vuln vector + effect):
//   exploit-network  from a compromised host S over a network edge S->T to a vuln with vector=network
//                    rce / auth-bypass -> admin on T;  cred-exposure -> user on T (relay / token reuse)
//   exploit-client   same reachability, vector=client, effect=rce -> user on T (runs as the session user)
//   pivot-local      ASSUMPTION A1 (switchable): over a network edge S->T to a vuln with vector=local and
//                    effect cred-exposure / privesc -> user on T. See the note below.
//   privesc          on host T with a privesc vuln: user -> admin
//   steal-creds      on host T, take the credentials of users with a live session (session edge) when
//                    the attacker is admin there, OR T has a cred-exposure vuln, OR T has a client-rce vuln
//   use-creds        stolen identity U@S -> asset A via an access edge U->A, replayed from S, so S must
//                    have a network edge to A; privilege admin -> admin on A, user -> user on A
//
// Assumption A1 (why it exists): in the seed, app-01 and ws-dev-01 only carry LOCAL vulns, so under a strict
// reading nothing can ever land on them and ground-truth paths 1 and 3 (PROJECT_STATE section 8) are
// unreachable. A1 lets a compromised host with a network edge to such a target get an unprivileged foothold
// there (exposed service / trust relationship) at a reduced probability. The target must still carry a vuln,
// so patching it still removes the step. Turn it off with { localPivot: false } to see the strict model.

// localPivot (A1) is OFF by default since the seed was fixed (D-017): ground-truth paths exist in the strict model.
// maxPathsPerTarget only limits how many paths are LISTED; summary counts and choke points use every path.
const DEFAULTS = { localPivot: false, maxDepth: 14, maxPathsPerTarget: 100 };

// Probability constants (kept in one place so they are easy to explain in the report)
const P = {
  CLIENT_FACTOR: 0.7, // client-side exploits need user interaction
  PIVOT_FACTOR: 0.5, // assumption A1 penalty
  CREDS: 0.9, // credential theft by admin / in-context code, and credential replay
};

const hKey = (id, lvl) => `h:${id}:${lvl}`;
const iKey = (user, host) => `i:${user}@${host}`;
const isRemoteEffect = (e) => e === "rce" || e === "auth-bypass";

function sessionUsers(graph, host) {
  const users = [];
  graph.forEachInEdge(host, (key, a, source) => {
    if (a.type === "session") users.push({ user: source, edge: key });
  });
  return users;
}

// Steps available from one state. Returns [{ from, to, kind, edge, vuln, p, assumption, text }]
function stepsFrom(graph, state, opts) {
  const out = [];
  const [tag, a, b] = state.split(":");

  // --- host states: h:<id>:<lvl> ---
  if (tag === "h") {
    const S = a;
    const lvl = b;
    const Sattr = graph.getNodeAttributes(S);

    // network-edge steps
    graph.forEachOutEdge(S, (edgeKey, ea, _s, T) => {
      if (ea.type !== "network") return;
      for (const v of graph.getNodeAttribute(T, "vulns")) {
        const base = v.cvss / 10;
        const via = `${ea.protocol}/${ea.port}`;
        if (v.vector === "network" && isRemoteEffect(v.effect)) {
          out.push({ from: state, to: hKey(T, "admin"), kind: "exploit-network", edge: edgeKey, vuln: v.id, p: base, text: `Exploit ${v.id} (${v.title}) on ${T} over ${via}` });
        } else if (v.vector === "network" && v.effect === "cred-exposure") {
          out.push({ from: state, to: hKey(T, "user"), kind: "exploit-network", edge: edgeKey, vuln: v.id, p: base, text: `Abuse ${v.id} (${v.title}) on ${T} over ${via}` });
        } else if (v.vector === "client" && v.effect === "rce") {
          out.push({ from: state, to: hKey(T, "user"), kind: "exploit-client", edge: edgeKey, vuln: v.id, p: base * P.CLIENT_FACTOR, text: `Deliver client-side exploit ${v.id} (${v.title}) to ${T} via ${via}` });
        } else if (opts.localPivot && v.vector === "local" && (v.effect === "cred-exposure" || v.effect === "privesc")) {
          out.push({ from: state, to: hKey(T, "user"), kind: "pivot-local", edge: edgeKey, vuln: v.id, p: base * P.PIVOT_FACTOR, assumption: "A1", text: `Pivot to ${T} over ${via} (foothold gated by ${v.id}, assumption A1)` });
        }
      }
    });

    // privilege escalation on the same host
    if (lvl === "user") {
      for (const v of Sattr.vulns) {
        if (v.effect === "privesc") {
          out.push({ from: state, to: hKey(S, "admin"), kind: "privesc", vuln: v.id, p: v.cvss / 10, text: `Escalate to admin on ${S} with ${v.id} (${v.title})` });
        }
      }
    }

    // credential theft from live sessions on this host
    const sessions = sessionUsers(graph, S);
    if (sessions.length) {
      const credVuln = Sattr.vulns.find((v) => v.effect === "cred-exposure");
      const clientVuln = Sattr.vulns.find((v) => v.vector === "client" && v.effect === "rce");
      let why = null;
      if (lvl === "admin") why = { p: P.CREDS, text: `admin on ${S} dumps session credentials` };
      else if (credVuln) why = { p: credVuln.cvss / 10, vuln: credVuln.id, text: `${credVuln.id} (${credVuln.title}) exposes credentials on ${S}` };
      else if (clientVuln) why = { p: P.CREDS, text: `code running in the user's session on ${S} takes their credentials` };
      if (why) {
        for (const s of sessions) {
          out.push({ from: state, to: iKey(s.user, S), kind: "steal-creds", edge: s.edge, vuln: why.vuln, p: why.p, text: `Steal ${s.user}'s credentials on ${S}: ${why.text}` });
        }
      }
    }
  }

  // --- identity states: i:<user>@<host> ---
  if (tag === "i") {
    const [user, host] = state.slice(2).split("@");
    graph.forEachOutEdge(user, (accessKey, ea, _u, A) => {
      if (ea.type !== "access") return;
      const net = graph.edge(host, A); // replayed from the host where the credentials were stolen
      if (!net || graph.getEdgeAttribute(net, "type") !== "network") return;
      const lvl = ea.privilege === "admin" ? "admin" : "user";
      out.push({ from: state, to: hKey(A, lvl), kind: "use-creds", edge: accessKey, netEdge: net, p: P.CREDS, text: `Use ${user}'s ${ea.privilege} access to ${A} from ${host}` });
    });
  }

  return out;
}

// Enumerates attack paths from the scenario's entry points to its critical assets.
function findAttackPaths(graph, scenario, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const entries = scenario.scenario.entryPoints;
  const critical = new Set(scenario.scenario.criticalAssets);
  const found = []; // raw paths
  const reachable = new Set(); // hosts reachable at all (attack surface)

  for (const entry of entries) {
    const start = hKey(entry, "admin");
    const seen = new Set([start]);
    const hostLevel = new Map([[entry, "admin"]]);
    const steps = [];

    const dfs = (state) => {
      const parts = state.split(":");
      if (parts[0] === "h") {
        reachable.add(parts[1]);
        if (critical.has(parts[1])) {
          found.push({ entry, target: parts[1], steps: steps.slice() });
          // keep searching: a longer path can still reach another critical asset
        }
      }
      if (steps.length >= opts.maxDepth) return;

      for (const st of stepsFrom(graph, state, opts)) {
        if (seen.has(st.to)) continue;
        const [t, x, y] = st.to.split(":");
        let prevLevel;
        if (t === "h") {
          prevLevel = hostLevel.get(x);
          if (prevLevel === "admin") continue; // already holds the best level there
          if (prevLevel === "user" && y === "user") continue;
          hostLevel.set(x, y);
        }
        seen.add(st.to);
        steps.push(st);
        dfs(st.to);
        steps.pop();
        seen.delete(st.to);
        if (t === "h") {
          if (prevLevel === undefined) hostLevel.delete(x);
          else hostLevel.set(x, prevLevel);
        }
      }
    };
    dfs(start);
  }

  // Shape each raw path for the API/UI and score it
  const shaped = found.map((raw) => shapePath(graph, raw));

  // Dedupe identical routes, rank by risk, cap per target
  const unique = new Map();
  for (const p of shaped) {
    const sig = p.target + "|" + p.steps.map((s) => s.to).join(">");
    if (!unique.has(sig)) unique.set(sig, p);
  }
  // Every unique path, ranked. Summary statistics are computed on ALL of them (not the capped list),
  // so counts and choke points are true values (D-017).
  const all = [...unique.values()].sort((a, b) => b.risk - a.risk || a.steps.length - b.steps.length);
  const byTarget = {};
  for (const p of all) (byTarget[p.target] ||= []).push(p);
  const paths = [];
  for (const target of Object.keys(byTarget)) paths.push(...byTarget[target].slice(0, opts.maxPathsPerTarget));
  paths.sort((a, b) => b.risk - a.risk);
  paths.forEach((p, i) => (p.id = `p${i + 1}`));
  // paths beyond the cap never get a listed id; summary only needs the full set
  const summary = summarize(all, critical, reachable, graph);
  summary.listedPaths = paths.length;
  summary.truncated = paths.length < all.length;

  return { options: opts, summary, paths };
}

function shapePath(graph, raw) {
  const nodes = [raw.entry];
  const edges = [];
  const steps = raw.steps.map((s, i) => {
    const toNode = s.to.startsWith("h:") ? s.to.split(":")[1] : s.to.slice(2).split("@")[0];
    if (s.kind === "use-creds") {
      // the identity node is already on the path; the replay goes user -> asset
      nodes.push(toNode);
      edges.push(s.edge);
    } else if (s.kind === "steal-creds") {
      nodes.push(toNode); // the user node
      edges.push(s.edge);
    } else if (s.kind === "privesc") {
      // same node, no new edge
    } else {
      nodes.push(toNode);
      edges.push(s.edge);
    }
    return { n: i + 1, kind: s.kind, text: s.text, to: toNode, level: s.to.startsWith("h:") ? s.to.split(":")[2] : "identity", vuln: s.vuln || null, probability: round(s.p), assumption: s.assumption || null };
  });
  const risk = raw.steps.reduce((acc, s) => acc * s.p, 1);
  return {
    entry: raw.entry,
    target: raw.target,
    risk: round(risk),
    length: steps.length,
    usesAssumption: steps.some((s) => s.assumption),
    nodes: [...new Set(nodes)],
    edges: [...new Set(edges)],
    steps,
  };
}

function summarize(paths, critical, reachable, graph) {
  const perTarget = {};
  for (const c of critical) perTarget[c] = { paths: 0, topRisk: 0 };
  const vulnUse = {};
  for (const p of paths) {
    perTarget[p.target].paths += 1;
    perTarget[p.target].topRisk = Math.max(perTarget[p.target].topRisk, p.risk);
    for (const v of new Set(p.steps.map((s) => s.vuln).filter(Boolean))) vulnUse[v] = (vulnUse[v] || 0) + 1;
  }
  // choke points: vulns that sit on the most paths (preview of Stage 2 ranking)
  const chokePoints = Object.entries(vulnUse)
    .map(([id, count]) => ({ vuln: id, paths: count, asset: assetOf(graph, id) }))
    .sort((a, b) => b.paths - a.paths);
  return {
    totalPaths: paths.length,
    criticalReached: Object.keys(perTarget).filter((c) => perTarget[c].paths > 0),
    criticalNotReached: Object.keys(perTarget).filter((c) => perTarget[c].paths === 0),
    perTarget,
    hostsReachable: [...reachable].filter((h) => h !== "internet").sort(),
    chokePoints,
  };
}

function assetOf(graph, vulnId) {
  let found = null;
  graph.forEachNode((id, a) => a.vulns.some((v) => v.id === vulnId) && (found = id));
  return found;
}

const round = (x) => Math.round(x * 1000) / 1000;

module.exports = { findAttackPaths, DEFAULTS };
