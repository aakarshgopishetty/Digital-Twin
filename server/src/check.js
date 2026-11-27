// Quick sanity check: validates the seed and prints a summary. Run: npm run check
const { loadScenario, validate, buildGraph, stats } = require("./graph");
const sc = loadScenario();
const errs = validate(sc);
if (errs.length) { console.error("Seed INVALID:\n - " + errs.join("\n - ")); process.exit(1); }
console.log("Seed valid.");
console.log(JSON.stringify(stats(buildGraph(sc)), null, 2));
