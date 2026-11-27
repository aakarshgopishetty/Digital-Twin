// Prints the attack paths found in the seed. Run: npm run paths  (add -- --pivot to enable optional assumption A1)
const { loadScenario, buildGraph } = require("./graph");
const { findAttackPaths } = require("./attackPaths");

const pivot = process.argv.includes("--pivot");
const sc = loadScenario();
const g = buildGraph(sc);
const res = findAttackPaths(g, sc, { localPivot: pivot });

console.log(`Mode: ${pivot ? "A1 pivot-local ON (optional assumption)" : "strict model (default)"}`);
console.log(JSON.stringify(res.summary, null, 2));
for (const p of res.paths) {
  console.log(`\n${p.id}  -> ${p.target}  risk ${p.risk}  steps ${p.length}${p.usesAssumption ? "  [uses A1]" : ""}`);
  console.log("   " + p.nodes.join(" -> "));
  p.steps.forEach((s) => console.log(`   ${s.n}. ${s.text}  (p=${s.probability})`));
}
