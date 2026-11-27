// Cytoscape stylesheet. Palette: light theme, white background, one colour per asset type,
// rose ring = critical asset, green ring = entry point.
// Highlight colours: sky blue = what is related to the selection, pink = selected attack path.
export const C = {
  bg: "#ffffff", text: "#0f172a",
  external: "#64748b", server: "#2563eb", workstation: "#7c3aed", database: "#d97706", user: "#0d9488",
  net: "#94a3b8", crit: "#e11d48", entry: "#16a34a", focus: "#0284c7", path: "#db2777",
};

export const graphStyle = [
  {
    selector: "node",
    style: {
      label: "data(display)",
      color: C.text,
      "font-size": 12,
      "font-weight": 600,
      "text-valign": "bottom",
      "text-margin-y": 6,
      "text-wrap": "wrap",
      "text-max-width": 110,
      "text-background-color": "#ffffff",
      "text-background-opacity": 0.92,
      "text-background-shape": "roundrectangle",
      "text-background-padding": 3,
      "z-index-compare": "manual",
      "z-index": 10,
      width: "mapData(maxCvss, 0, 10, 26, 44)",
      height: "mapData(maxCvss, 0, 10, 26, 44)",
      "background-color": "#64748b",
      "border-width": 2,
      "border-color": C.bg,
      "transition-property": "opacity",
      "transition-duration": "120ms",
      "underlay-opacity": 0,
    },
  },
  { selector: 'node[type="external"]', style: { shape: "star", "background-color": C.external } },
  { selector: 'node[type="server"]', style: { shape: "round-rectangle", "background-color": C.server } },
  { selector: 'node[type="workstation"]', style: { shape: "rectangle", "background-color": C.workstation } },
  { selector: 'node[type="database"]', style: { shape: "barrel", "background-color": C.database } },
  { selector: 'node[type="user"]', style: { shape: "ellipse", "background-color": C.user, width: 24, height: 24 } },
  { selector: "node[?entry]", style: { "border-width": 4, "border-color": C.entry } },
  { selector: "node[?critical]", style: { "border-width": 4, "border-color": C.crit } },

  {
    selector: "edge",
    style: {
      width: 1.3,
      "curve-style": "bezier",
      "line-color": C.net,
      "target-arrow-color": C.net,
      "target-arrow-shape": "triangle",
      "arrow-scale": 0.8,
      opacity: 0.8,
      "z-index-compare": "manual",
      "z-index": 1,
    },
  },
  // identity links (sessions / access) are hidden until asked for, selected, or part of a path
  { selector: "edge.identity", style: { display: "none" } },
  { selector: "edge.identity.show", style: { display: "element" } },
  { selector: 'edge[type="session"]', style: { "line-style": "dotted", "line-color": C.user, "target-arrow-color": C.user } },
  { selector: 'edge[type="access"]', style: { "line-style": "dashed", "line-color": C.database, "target-arrow-color": C.database } },
  { selector: 'edge[privilege="admin"]', style: { "line-color": "#e11d48", "target-arrow-color": "#e11d48" } },

  // selection: related elements highlighted, everything else slightly dimmed
  { selector: ".dim", style: { opacity: 0.3 } },
  { selector: "node.idle", style: { opacity: 0.6 } },
  { selector: "node.nbr", style: { "underlay-color": C.focus, "underlay-opacity": 0.22, "underlay-padding": 7 } },
  { selector: "node.focus", style: { "underlay-color": C.focus, "underlay-opacity": 0.38, "underlay-padding": 9 } },
  { selector: "edge.nbr", style: { "line-color": C.focus, "target-arrow-color": C.focus, width: 2.5, opacity: 1, "z-index": 5 } },

  // selected attack path
  { selector: ".faded", style: { opacity: 0.15 } },
  { selector: "node.onpath", style: { "underlay-color": C.path, "underlay-opacity": 0.3, "underlay-padding": 8 } },
  { selector: "edge.onpath", style: { "line-color": C.path, "target-arrow-color": C.path, width: 4, "line-style": "solid", opacity: 1, "z-index": 8 } },
];
