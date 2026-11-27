const express = require("express");
const cors = require("cors");
const { loadScenario, buildGraph, toCytoscape, stats } = require("./graph");
const { findAttackPaths } = require("./attackPaths");

const PORT = process.env.PORT || 5000;
const scenario = loadScenario();
const graph = buildGraph(scenario);

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ status: "ok", scenario: scenario.scenario.id }));
app.get("/api/scenario", (_req, res) => res.json(scenario.scenario));
app.get("/api/stats", (_req, res) => res.json(stats(graph)));
app.get("/api/graph", (_req, res) => res.json(toCytoscape(graph, scenario)));
// ?localPivot=true switches ON the optional assumption A1 (default is the strict model)
app.get("/api/attack-paths", (req, res) => {
  const localPivot = req.query.localPivot === "true";
  res.json(findAttackPaths(graph, scenario, { localPivot }));
});

app.listen(PORT, () => {
  const s = stats(graph);
  console.log(`Digital Twin server on http://localhost:${PORT}`);
  console.log(`Loaded "${scenario.scenario.name}": ${s.nodes} nodes, ${s.edges} edges, ${s.vulnerabilities} vulnerabilities`);
});
