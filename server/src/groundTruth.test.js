// Ground-truth tests for the attack-path engine. Run: npm test  (Node 18+)
// These encode the known paths from PROJECT_STATE section 8, so path-identification accuracy
// is checked automatically instead of by eye.
const test = require("node:test");
const assert = require("node:assert");
const { loadScenario, buildGraph } = require("./graph");
const { findAttackPaths } = require("./attackPaths");

// Runs the engine on a copy of the seed, optionally after removing vulnerabilities (a mini what-if).
function run({ patched = [], options = {} } = {}) {
  const sc = JSON.parse(JSON.stringify(loadScenario()));
  sc.nodes.forEach((n) => (n.vulns = n.vulns.filter((v) => !patched.includes(v.id))));
  return findAttackPaths(buildGraph(sc), sc, options);
}

// true if `seq` appears in `nodes` in order (not necessarily adjacent)
function inOrder(nodes, seq) {
  let i = 0;
  for (const n of nodes) if (n === seq[i]) i++;
  return i === seq.length;
}
const hasRoute = (res, target, seq) => res.paths.some((p) => p.target === target && inOrder(p.nodes, seq));

test("strict model (A1 off) reaches all three critical assets", () => {
  const r = run();
  assert.deepStrictEqual(r.summary.criticalNotReached, []);
  assert.strictEqual(r.options.localPivot, false);
  assert.ok(r.paths.every((p) => !p.usesAssumption));
});

test("ground truth 1: internet -> web-01 -> app-01 -> db-01", () => {
  assert.ok(hasRoute(run(), "db-01", ["internet", "web-01", "app-01", "db-01"]));
});

test("ground truth 2: internet -> mail-01 -> workstation -> file-01 -> backup-01 -> dc-01", () => {
  const r = run();
  assert.ok(hasRoute(r, "dc-01", ["internet", "mail-01", "ws-hr-01", "file-01", "backup-01", "dc-01"]));
});

test("ground truth 3: ws-dev-01 -> jump-01 -> dc-01 and db-02", () => {
  const r = run();
  assert.ok(hasRoute(r, "dc-01", ["internet", "mail-01", "ws-dev-01", "jump-01", "dc-01"]));
  assert.ok(hasRoute(r, "db-02", ["internet", "mail-01", "ws-dev-01", "jump-01", "db-02"]));
});

test("summary counts every path, not just the listed ones", () => {
  const capped = run({ options: { maxPathsPerTarget: 2 } });
  const full = run();
  assert.strictEqual(capped.summary.totalPaths, full.summary.totalPaths);
  assert.deepStrictEqual(capped.summary.chokePoints, full.summary.chokePoints);
  assert.ok(capped.paths.length < full.summary.totalPaths);
  assert.strictEqual(capped.summary.truncated, true);
  assert.strictEqual(full.summary.truncated, false);
  assert.ok(full.summary.chokePoints.every((c) => c.paths <= full.summary.totalPaths));
});

test("patching the top choke point removes paths and never adds any", () => {
  const base = run();
  const top = base.summary.chokePoints[0].vuln;
  const after = run({ patched: [top] });
  assert.ok(after.summary.totalPaths < base.summary.totalPaths);
  const sig = (p) => p.target + "|" + p.steps.map((s) => s.to).join(">");
  const baseSigs = new Set(base.paths.map(sig));
  assert.ok(after.paths.every((p) => baseSigs.has(sig(p))), "patching must not create new paths");
  assert.ok(after.paths.every((p) => !p.steps.some((s) => s.vuln === top)));
});

test("patching every vulnerability leaves no attack paths", () => {
  const sc = loadScenario();
  const all = sc.nodes.flatMap((n) => n.vulns.map((v) => v.id));
  const r = run({ patched: all });
  assert.strictEqual(r.summary.totalPaths, 0);
});

test("A1 is optional and only adds paths", () => {
  const strict = run();
  const pivot = run({ options: { localPivot: true } });
  assert.ok(pivot.summary.totalPaths >= strict.summary.totalPaths);
});
