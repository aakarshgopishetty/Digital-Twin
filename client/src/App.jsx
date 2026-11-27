import { useEffect, useRef, useState } from "react";
import cytoscape from "cytoscape";
import { graphStyle, C } from "./graphStyle.js";
import { runLayout } from "./layout.js";

export default function App() {
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [stats, setStats] = useState(null);
  const [names, setNames] = useState({}); // node id -> friendly label
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [localPivot, setLocalPivot] = useState(false);
  const [attack, setAttack] = useState(null);
  const [activePath, setActivePath] = useState(null);
  const [showIdentity, setShowIdentity] = useState(false);
  const [layoutMode, setLayoutMode] = useState("zones");
  const [targetFilter, setTargetFilter] = useState("all");
  const [tab, setTab] = useState("summary");
  const [bands, setBands] = useState(null);
  const [, setTick] = useState(0); // re-render the zone bands when the view pans/zooms

  // Graph + stats (once)
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch("/api/graph"), fetch("/api/stats")])
      .then(async ([g, s]) => {
        if (!g.ok || !s.ok) throw new Error("API returned an error. Is the server running on port 5000?");
        return [await g.json(), await s.json()];
      })
      .then(([graph, st]) => {
        if (cancelled) return;
        setStats(st);
        setNames(Object.fromEntries(graph.nodes.map((n) => [n.data.id, n.data.label])));
        const cy = cytoscape({ container: containerRef.current, elements: graph, style: graphStyle, wheelSensitivity: 0.2 });
        // graph label = friendly name + hostname, so graph nodes map 1:1 to ids in the sidebar
        cy.nodes().forEach((n) => {
          const same = n.data("label").toLowerCase() === n.id().toLowerCase();
          n.data("display", same ? n.data("label") : `${n.data("label")}\n${n.id()}`);
        });
        cy.edges().filter((e) => e.data("type") !== "network").addClass("identity");
        cy.on("tap", "node, edge", (evt) => {
          setSelected({ kind: evt.target.isNode() ? "node" : "edge", ...evt.target.data() });
          setTab("details");
        });
        cy.on("tap", (evt) => evt.target === cy && setSelected(null));
        let raf = 0;
        cy.on("viewport resize", () => {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => setTick((t) => t + 1));
        });
        cyRef.current = cy;
        setReady(true);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
      cyRef.current?.destroy();
    };
  }, []);

  // Layout (on load and when switched)
  useEffect(() => {
    if (!ready) return;
    setBands(runLayout(cyRef.current, layoutMode));
    setTick((t) => t + 1);
  }, [ready, layoutMode]);

  // Attack paths (on load and when the assumption toggle changes)
  useEffect(() => {
    setActivePath(null);
    fetch(`/api/attack-paths?localPivot=${localPivot}`)
      .then((r) => {
        if (!r.ok) throw new Error("Attack-path API returned an error.");
        return r.json();
      })
      .then(setAttack)
      .catch((e) => setError(e.message));
  }, [localPivot]);

  // Highlighting: an active attack path wins; otherwise the selection and everything related to it
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().removeClass("faded onpath dim nbr focus show idle");
    if (showIdentity) cy.edges(".identity").addClass("show");
    else cy.nodes('[type="user"]').addClass("idle"); // users stay quiet until identity links are on

    if (activePath) {
      const keep = new Set([...activePath.nodes, ...activePath.edges]);
      cy.elements().forEach((el) => {
        if (keep.has(el.id())) {
          el.addClass("onpath").removeClass("idle");
          if (el.isEdge()) el.addClass("show");
        } else el.addClass("faded");
      });
      return;
    }
    if (!selected) return;
    const el = cy.getElementById(selected.id);
    if (el.empty()) return;
    const group = el.isNode() ? el.closedNeighborhood() : el.union(el.connectedNodes());
    cy.elements().addClass("dim");
    group.removeClass("dim idle").addClass("nbr");
    group.edges().addClass("show");
    el.addClass("focus");
  }, [activePath, selected, showIdentity, ready]);

  // Esc clears the current path and selection
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setActivePath(null);
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Select an asset from the side panel (summary rows, choke points)
  const focusNode = (id) => {
    const cy = cyRef.current;
    if (!cy) return;
    const n = cy.getElementById(id);
    if (n.empty()) return;
    setActivePath(null);
    setSelected({ kind: "node", ...n.data() });
    setTab("details");
    cy.animate({ center: { eles: n } }, { duration: 250 });
  };

  const hostTotal = stats ? (stats.nodesByType.server || 0) + (stats.nodesByType.workstation || 0) + (stats.nodesByType.database || 0) : 0;
  const cy = cyRef.current;

  return (
    <div className="app">
      <header>
        <h1>Cybersecurity Digital Twin</h1>
        {stats && (
          <span className="stats">
            {stats.nodes} nodes · {stats.edges} edges · {stats.vulnerabilities} vulnerabilities
            {attack && ` · ${attack.summary.totalPaths} attack paths`}
          </span>
        )}
      </header>
      <main>
        <div className="graphwrap">
          {bands && cy && <ZoneBands cy={cy} bands={bands} />}
          <div className="graph" ref={containerRef} />
          <div className="toolbar">
            <button className={layoutMode === "zones" ? "on" : ""} onClick={() => setLayoutMode("zones")}>Zones</button>
            <button className={layoutMode === "force" ? "on" : ""} onClick={() => setLayoutMode("force")}>Force</button>
            <button className={showIdentity ? "on" : ""} onClick={() => setShowIdentity((v) => !v)}>Identity links</button>
            <button onClick={() => setBands(runLayout(cyRef.current, layoutMode))}>Fit</button>
          </div>
          <Legend />
        </div>
        <aside>
          <div className="tabs">
            <button className={tab === "summary" ? "on" : ""} onClick={() => setTab("summary")}>Summary</button>
            <button className={tab === "paths" ? "on" : ""} onClick={() => setTab("paths")}>Paths{attack ? ` (${attack.summary.totalPaths})` : ""}</button>
            <button className={tab === "details" ? "on" : ""} onClick={() => setTab("details")}>Details</button>
          </div>
          <div className="tabbody">
            {error && <p className="error">{error}</p>}
            {tab === "summary" && <RiskSummary attack={attack} hostTotal={hostTotal} names={names} onFocus={focusNode} />}
            {tab === "paths" && (
              <AttackPaths attack={attack} names={names} active={activePath} onPick={setActivePath} localPivot={localPivot} onToggle={setLocalPivot} filter={targetFilter} onFilter={setTargetFilter} />
            )}
            {tab === "details" && <Details item={selected} />}
          </div>
        </aside>
      </main>
    </div>
  );
}

// Subtle background bands behind the graph: one per network zone plus a dashed identities tray.
// Positions are computed from the Cytoscape pan/zoom so they follow the graph.
function ZoneBands({ cy, bands }) {
  const z = cy.zoom();
  const p = cy.pan();
  return (
    <div className="bands">
      {bands.map((b) => (
        <div key={b.key} className={`band ${b.kind}`} style={{ left: b.x1 * z + p.x, top: b.y1 * z + p.y, width: (b.x2 - b.x1) * z, height: (b.y2 - b.y1) * z }}>
          <span>{b.label}</span>
        </div>
      ))}
    </div>
  );
}

const Name = ({ names, id }) => (
  <>
    <b>{names[id] || id}</b> <span className="mono">{names[id] && names[id] !== id ? id : ""}</span>
  </>
);

function RiskSummary({ attack, hostTotal, names, onFocus }) {
  if (!attack) return <section className="card"><h2>Risk summary</h2><p className="hint">Loading…</p></section>;
  const { summary } = attack;
  const critical = Object.keys(summary.perTarget);
  const maxRisk = Math.max(0, ...critical.map((c) => summary.perTarget[c].topRisk));
  const tiles = [
    [summary.totalPaths, "attack paths"],
    [`${summary.criticalReached.length}/${critical.length}`, "critical assets reachable"],
    [`${summary.hostsReachable.length}/${hostTotal}`, "hosts reachable"],
    [maxRisk.toFixed(2), "highest path risk (0–1)"],
  ];
  const choke = summary.chokePoints.slice(0, 5);
  return (
    <section className="card">
      <h2>Risk summary</h2>
      <div className="tiles">
        {tiles.map(([v, t]) => (
          <div key={t} className="tile"><b>{v}</b><span>{t}</span></div>
        ))}
      </div>
      <h3>Critical assets</h3>
      <p className="hint">Risk = chance the best path to the asset succeeds. Bars are on a 0–1 scale.</p>
      {critical.map((c) => {
        const t = summary.perTarget[c];
        return (
          <button key={c} className="rowbtn" onClick={() => onFocus(c)}>
            <span className="rowtop"><span><Name names={names} id={c} /></span><span className="hint">{t.paths} paths · risk {t.topRisk.toFixed(2)}</span></span>
            <span className="bar"><i className="crit" style={{ width: `${t.topRisk * 100}%` }} /></span>
          </button>
        );
      })}
      <h3>Top choke points</h3>
      <p className="hint">Vulnerabilities on the most attack paths (bar = share of all {summary.totalPaths} paths). Fixing these cuts the most routes.</p>
      {choke.map((c) => (
        <button key={c.vuln} className="rowbtn" onClick={() => onFocus(c.asset)}>
          <span className="rowtop"><span><b className="mono">{c.vuln}</b></span><span className="hint">{names[c.asset] || c.asset} · {c.paths} paths · {Math.round((c.paths / summary.totalPaths) * 100)}%</span></span>
          <span className="bar"><i style={{ width: `${(c.paths / summary.totalPaths) * 100}%` }} /></span>
        </button>
      ))}
    </section>
  );
}

function AttackPaths({ attack, names, active, onPick, localPivot, onToggle, filter, onFilter }) {
  if (!attack) return <section className="card"><h2>Attack paths</h2><p className="hint">Loading…</p></section>;
  const { summary, paths } = attack;
  const targets = Object.keys(summary.perTarget);
  const shown = filter === "all" ? paths : paths.filter((p) => p.target === filter);
  return (
    <section className="card">
      <h2>Attack paths</h2>
      <label className="toggle">
        <input type="checkbox" checked={localPivot} onChange={(e) => onToggle(e.target.checked)} />
        Optional assumption A1: pivot onto hosts that only have local vulns
      </label>
      {summary.criticalNotReached.length > 0 && <p className="hint">Not reached: {summary.criticalNotReached.join(", ")}</p>}
      <div className="filters">
        {["all", ...targets].map((t) => (
          <button key={t} className={filter === t ? "on" : ""} onClick={() => onFilter(t)}>{t === "all" ? `All (${paths.length})` : t}</button>
        ))}
      </div>
      <p className="hint">Bars show path risk on a 0–1 scale. Click a path to highlight it on the graph.</p>
      <div className="paths">
        {shown.map((p) => (
          <button key={p.id} className={"path" + (active?.id === p.id ? " active" : "")} onClick={() => onPick(active?.id === p.id ? null : p)}>
            <span className="ptitle"><span><Name names={names} id={p.target} /></span><span className="risk">risk {p.risk.toFixed(2)}</span></span>
            <span className="bar"><i className="pink" style={{ width: `${p.risk * 100}%` }} /></span>
            <span className="hint">{p.length} steps{p.usesAssumption ? " · A1" : ""} · <span className="mono">{p.nodes.join(" → ")}</span></span>
          </button>
        ))}
      </div>
      {active && (
        <ol className="steps">
          {active.steps.map((s) => (
            <li key={s.n}>
              {s.text} <span className="hint">p={s.probability}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="hint">Esc clears the selection.</p>
    </section>
  );
}

const Star = ({ fill, stroke }) => (
  <svg width="14" height="14" viewBox="0 0 24 24"><polygon points="12,2 15,9 22,9.3 16.5,14 18.3,21 12,17 5.7,21 7.5,14 2,9.3 9,9" fill={fill} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" /></svg>
);

function Legend() {
  const shapes = [
    ["Server", C.server, "4px"],
    ["Workstation", C.workstation, "0"],
    ["Database", C.database, "45% / 20%"],
    ["User", C.user, "50%"],
  ];
  return (
    <div className="legend">
      <span className="chip"><Star fill={C.external} stroke={C.entry} />Internet (external · entry)</span>
      {shapes.map(([t, c, r]) => (
        <span key={t} className="chip"><i style={{ background: c, borderRadius: r }} />{t}</span>
      ))}
      <span className="chip"><i className="ring" style={{ borderColor: C.crit }} />Critical asset</span>
      <span className="chip"><i className="line" style={{ background: C.focus }} />Selected</span>
      <span className="chip"><i className="line" style={{ background: C.path }} />Attack path</span>
    </div>
  );
}

function Details({ item }) {
  if (!item) return <section className="card"><h2>Details</h2><p className="hint">Click a node or edge on the graph, or an asset in the summary. Related assets light up.</p></section>;
  if (item.kind === "edge") {
    return (
      <section className="card">
        <h2>Connection</h2>
        <p><b className="mono">{item.source}</b> → <b className="mono">{item.target}</b></p>
        <p>Type: {item.type}</p>
        {item.port && <p>Port: {item.port} ({item.protocol})</p>}
        {item.privilege && <p>Privilege: {item.privilege}</p>}
      </section>
    );
  }
  return (
    <section className="card">
      <h2>{item.label}</h2>
      <p className="hint"><span className="mono">{item.id}</span> · {item.type} · zone: {item.zone}</p>
      {item.critical && <p className="tag crit">Critical asset</p>}
      {item.entry && <p className="tag entry">Attacker entry point</p>}
      <h3>Vulnerabilities ({item.vulnCount})</h3>
      {item.vulns.length === 0 && <p className="hint">None modelled.</p>}
      {item.vulns.map((v) => (
        <div key={v.id} className="vuln">
          <b className="mono">{v.id}</b> · CVSS {v.cvss}
          <div>{v.title}</div>
          <div className="hint">vector: {v.vector} · effect: {v.effect}</div>
        </div>
      ))}
    </section>
  );
}
