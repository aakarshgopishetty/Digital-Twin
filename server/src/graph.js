// Builds the in-memory digital twin (a Graphology directed graph) from a scenario JSON file.
const fs = require("fs");
const path = require("path");
const { DirectedGraph } = require("graphology");

const SEED_PATH = path.join(__dirname, "..", "data", "enterprise-acme.json");

function loadScenario(file = SEED_PATH) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// Validates the seed so bad data fails loudly instead of producing a silently wrong graph.
function validate(scenario) {
  const errors = [];
  const ids = new Set();
  for (const n of scenario.nodes) {
    if (ids.has(n.id)) errors.push(`Duplicate node id: ${n.id}`);
    ids.add(n.id);
  }
  scenario.edges.forEach((e, i) => {
    if (!ids.has(e.source)) errors.push(`Edge #${i}: unknown source "${e.source}"`);
    if (!ids.has(e.target)) errors.push(`Edge #${i}: unknown target "${e.target}"`);
  });
  for (const id of [...scenario.scenario.entryPoints, ...scenario.scenario.criticalAssets]) {
    if (!ids.has(id)) errors.push(`Scenario references unknown node "${id}"`);
  }
  return errors;
}

function buildGraph(scenario = loadScenario()) {
  const errors = validate(scenario);
  if (errors.length) throw new Error("Invalid scenario:\n - " + errors.join("\n - "));

  const graph = new DirectedGraph();
  for (const n of scenario.nodes) graph.addNode(n.id, { ...n });
  scenario.edges.forEach((e, i) => {
    const key = `e${i + 1}`;
    graph.addDirectedEdgeWithKey(key, e.source, e.target, { ...e, id: key });
  });
  return graph;
}

function maxCvss(vulns) {
  return vulns.reduce((m, v) => Math.max(m, v.cvss), 0);
}

// Converts the graph to the {nodes, edges} "elements" format Cytoscape.js consumes (used in Milestone 2).
function toCytoscape(graph, scenario) {
  const critical = new Set(scenario.scenario.criticalAssets);
  const entries = new Set(scenario.scenario.entryPoints);
  const nodes = graph.mapNodes((id, a) => ({
    data: {
      id, label: a.label, type: a.type, zone: a.zone,
      critical: critical.has(id), entry: entries.has(id),
      vulnCount: a.vulns.length, maxCvss: maxCvss(a.vulns), vulns: a.vulns,
    },
  }));
  const edges = graph.mapEdges((key, a, s, t) => ({
    data: { id: key, source: s, target: t, type: a.type, port: a.port, protocol: a.protocol, privilege: a.privilege },
  }));
  return { nodes, edges };
}

function stats(graph) {
  const byType = {};
  graph.forEachNode((_, a) => (byType[a.type] = (byType[a.type] || 0) + 1));
  const edgeTypes = {};
  graph.forEachEdge((_, a) => (edgeTypes[a.type] = (edgeTypes[a.type] || 0) + 1));
  let vulns = 0;
  graph.forEachNode((_, a) => (vulns += a.vulns.length));
  return { nodes: graph.order, edges: graph.size, nodesByType: byType, edgesByType: edgeTypes, vulnerabilities: vulns };
}

module.exports = { loadScenario, validate, buildGraph, toCytoscape, stats };
