// Layouts for the graph. Default "zones" lays hosts out in columns by network zone
// (external -> dmz -> lan -> server -> restricted) with users in a row underneath, so attack
// paths read left to right. "force" is the physics layout, tuned with more spacing than before.
const ZONES = ["external", "dmz", "lan", "server", "restricted"];
export const ZONE_LABELS = {
  external: "External",
  dmz: "DMZ",
  lan: "Workstations (LAN)",
  server: "Internal servers",
  restricted: "Restricted · critical",
};
const COL_W = 250;
const ROW_H = 115;

export function zonePositions(cy) {
  const pos = {};
  const cols = ZONES.map((z) => cy.nodes().filter((n) => n.data("zone") === z).map((n) => n.id()));
  const rowIndex = {}; // node id -> y slot, used to order the next column

  cols.forEach((ids, c) => {
    if (c > 0) {
      // order by the average slot of already-placed network neighbours to reduce edge crossings
      const score = (id) => {
        const ns = cy.getElementById(id).incomers("edge[type='network']").sources().map((n) => rowIndex[n.id()]).filter((v) => v !== undefined);
        return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 99;
      };
      ids.sort((a, b) => score(a) - score(b));
    }
    ids.forEach((id, i) => {
      rowIndex[id] = i;
    });
  });

  const tallest = Math.max(...cols.map((c) => c.length));
  cols.forEach((ids, c) => {
    const offset = ((tallest - ids.length) * ROW_H) / 2; // centre each column
    ids.forEach((id, i) => (pos[id] = { x: c * COL_W, y: offset + i * ROW_H }));
  });

  // users: one row below the hosts, spread across the width
  const users = cy.nodes().filter((n) => n.data("zone") === "identity").map((n) => n.id());
  const width = (ZONES.length - 1) * COL_W;
  const usersY = (tallest - 1) * ROW_H + 155;
  users.forEach((id, i) => {
    pos[id] = { x: users.length > 1 ? (i * width) / (users.length - 1) : width / 2, y: usersY };
  });
  return { pos, tallest, usersY };
}

// Background bands (model coordinates) for the zone columns and the identities tray.
export function zoneBoxes({ tallest, usersY }) {
  const top = -75;
  const bottom = (tallest - 1) * ROW_H + 70;
  const boxes = ZONES.map((z, c) => ({
    key: z, label: ZONE_LABELS[z], kind: z === "restricted" ? "crit" : "zone",
    x1: c * COL_W - COL_W / 2 + 8, x2: c * COL_W + COL_W / 2 - 8, y1: top, y2: bottom,
  }));
  boxes.push({
    key: "identity", label: "Identities", kind: "tray",
    x1: -COL_W / 2 + 8, x2: (ZONES.length - 1) * COL_W + COL_W / 2 - 8, y1: usersY - 60, y2: usersY + 70,
  });
  return boxes;
}

// Runs the layout; returns the zone bands for "zones" mode, or null for "force".
export function runLayout(cy, mode) {
  if (mode === "force") {
    cy.layout({
      name: "cose", animate: false, randomize: false, fit: true, padding: 40,
      nodeRepulsion: () => 60000,
      idealEdgeLength: (e) => (e.data("type") === "network" ? 150 : 70),
      edgeElasticity: (e) => (e.data("type") === "network" ? 80 : 20),
      nodeOverlap: 40, gravity: 0.4, numIter: 3000, componentSpacing: 80,
    }).run();
    return null;
  }
  const layout = zonePositions(cy);
  const boxes = zoneBoxes(layout);
  // fit to the bands (not just the nodes) so the zone headers are inside the view
  const xs = boxes.flatMap((b) => [b.x1, b.x2]);
  const ys = boxes.flatMap((b) => [b.y1, b.y2]);
  cy.layout({ name: "preset", positions: (n) => layout.pos[n.id()], fit: false, animate: false }).run();
  const w = cy.width();
  const h = cy.height();
  const pad = 20;
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const zoom = Math.min((w - 2 * pad) / (maxX - minX), (h - 2 * pad - 50) / (maxY - minY)); // 50px spare for the legend
  cy.zoom(zoom);
  cy.pan({ x: pad - minX * zoom + (w - 2 * pad - (maxX - minX) * zoom) / 2, y: pad - minY * zoom });
  return boxes;
}
