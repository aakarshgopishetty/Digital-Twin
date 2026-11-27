# PROJECT_STATE.md — Cybersecurity Digital Twin

> **For any new Claude chat:** read this file FIRST and fully; it is the single source of truth.
> Rules: work incrementally; one small runnable milestone at a time; resume from "Current Status" if a prior chat stopped midway; update this file at the end of every session (Sections 4-9); do not contradict the Decisions Log (Section 5) without asking the user.

## 1. Project Summary
Cybersecurity digital twin of a simulated enterprise network. Models workstations, servers, databases, users, permissions, connections, vulnerabilities as one connected graph. Finds attack paths to critical assets, visualizes risk, simulates defensive changes (patch, restrict network access, remove privilege), and ranks mitigations by attack paths blocked per estimated cost, with traceable evidence. Differentiator: remediation-focused engine vs a simple severity-only baseline. Source plan: `Digital_Twin.pdf`.

## 2. People and Context
- Students: Bogoju Shiva Sai (23011A6217), Aakarsh Gopishetty (23011A6218), Marri Sri Sai Reddy (23011A6221). Guide: Dr. O. B. V. Ramanaiah (Senior Professor).
- Aakarsh does the whole build himself and leads architecture/integration. Cybersecurity B.Tech student; knows pentesting well, so skip security basics. Explain graph modelling and code decisions briefly.
- Environment: Windows 11, Node.js only (MongoDB NOT installed yet). JavaScript (no TypeScript). Git + GitHub, monorepo.

## 3. Scope
- **Stage 1 (current; review/demo in about 1 week from 2026-11-25):** live demo + PPT + progress report. Target: graph visualization + first attack-path detection on a seeded ~20-asset enterprise.
- **Stage 2 (next semester):** MongoDB persistence, what-if simulation, remediation ranking vs severity baseline, real CVE integration, evaluation metrics, scenario comparison.
- **Out of scope for Stage 1:** MongoDB, real CVE data, remediation ranking, auth, multi-scenario UI.

## 4. Current Status
- Last updated: 2026-11-27
- Milestone 1 DONE (seed validates, API returns graph, verified by user on Windows).
- Milestone 2 DONE (React + Cytoscape graph view; build verified; user ran it).
- Milestone 3 DONE (attack-path engine, API, path highlighting; user ran and tested it).
- Milestone 4 BUILT (risk summary, choke points, path filters, light theme, zone bands, tabbed sidebar). User has run the UI and sent feedback; the latest UI pass (D-015) was built in the sandbox, **awaiting the user's run on Windows**.
- Review fixes DONE (D-017): uncapped summary counts, seed fixed so ground truth holds in the strict model, A1 now optional and OFF by default, ground-truth tests (`npm test`, 8 passing). **Awaiting the user replacing the changed files and running `npm test` + the UI.**
- **Next step: run the UI, take screenshots (default view, a path to db-01, top choke point, A1 toggled on), then Milestone 5 (PPT + report material).**
- Blockers: none. Assumption A1 question is resolved by D-017.

## 5. Decisions Log
- D-001 JS (not TS), MERN stack, monorepo `client/` + `server/`.
- D-002 Graphology for graph model/traversal; Cytoscape.js for visualization.
- D-003 Stage 1 uses a JSON seed file; MongoDB deferred to Stage 2 (not installed, not needed for demo).
- D-004 Synthetic CVSS-like vulnerabilities (ids `SYN-2026-xxx`); real CVEs later.
- D-005 Scenario "acme-v1": 20 nodes (1 external, 8 servers, 5 workstations, 2 databases, 4 users), 35 edges.
- D-006 Edge types: `network` (connectivity w/ port, protocol), `session` (user has live session on host), `access` (user privilege user/admin on asset).
- D-007 Vuln fields: id, title, cvss, vector (network/client/local), effect (rce/privesc/cred-exposure/auth-bypass). Effect+vector will drive attack-step rules in M3.
- D-008 Critical assets (crown jewels): dc-01, db-01, db-02. Entry point: internet.
- D-009 Backend CommonJS, Express 4, port 5000. Seed validated on load (unknown node refs fail loudly).
- D-010 Client: Vite + React 18 (JSX, no TypeScript), Cytoscape.js in a plain useEffect (no wrapper library). Dev server on port 5173 proxies `/api` to `localhost:5000`.
- D-011 Layout: Cytoscape `cose` (force-directed). Visual encoding: shape/colour = asset type, size = max CVSS, red border = critical, green border = entry point; edge style: gray solid = network, green dotted = session, orange dashed = access (red = admin).
- D-013 Attack-step rules (M3): states are host-user, host-admin, and stolen identity (user@host). Steps: exploit-network (vector network; rce/auth-bypass -> admin, cred-exposure -> user), exploit-client (client rce -> user, x0.7), privesc (same host user -> admin), steal-creds (live session users; needs admin, or a cred-exposure vuln, or a client-rce vuln on the host), use-creds (access edge, replayed from the host where stolen, needs a network edge to the asset). Step probability = cvss/10, credential steps 0.9; path risk = product of step probabilities. Constants live in `P` in attackPaths.js.
- D-014 (superseded by D-017: now OFF by default) Assumption A1 (pivot-local), was ON by default, switchable (`?localPivot=false`, UI checkbox, `npm run paths -- --strict`): a compromised host with a network edge to a host whose only vulns are `local` (app-01, ws-dev-01) gets an unprivileged foothold there at x0.5 probability. Needed because the seed gives those hosts no remote entry, so ground-truth paths 1 and 3 do not exist without it. The target must still carry a vuln, so patching it still blocks the step. Pending user confirmation; alternative is to change the seed instead.
- D-011 (superseded in part by D-015): layout is no longer `cose` by default; visual colours are now the light palette in D-015.
- D-012 Workflow: the zip is sent only at the start of a chat. Afterwards Claude gives exact files or edits to copy-paste.
- D-015 UI (M4): light theme (white canvas, slate text; colours live in `C` in `graphStyle.js` and the CSS variables in `styles.css`). Default layout "zones": columns external, dmz, lan, server, restricted, users in a dashed "Identities" tray underneath, with labelled background bands (`ZoneBands` in `App.jsx`, geometry from `layout.js`); "Force" (`cose`, tuned spacing) is the alternative. Identity edges (session/access) are hidden unless the "Identity links" toggle is on, the edge is on the selection, or it is on the active path; user nodes are dimmed while hidden. Selecting a node/edge highlights it and its neighbours (sky blue halo) and dims the rest; an active attack path overrides this (pink). Node labels show friendly name + hostname on two lines, on a white pill, nodes drawn above edges. Sidebar tabs: Summary | Paths (n) | Details (clicking a node or edge switches to Details). Risk bars use a 0-1 scale; choke-point bars show the share of all paths. Esc clears selection and path.
- D-017 Review fixes (2026-11-27). (a) Seed changed instead of relying on A1: ws-dev-01 gained SYN-2026-014 (client rce, 6.8, mail client link preview) and app-01 gained SYN-2026-015 (network cred-exposure, 7.5, unauthenticated config endpoint); seed is now 15 vulns, still 20 nodes / 35 edges. All three ground-truth paths exist in the strict model. (b) A1 is optional and OFF by default (server `?localPivot=true`, UI checkbox, `npm run paths -- --pivot`). (c) `findAttackPaths` computes summary (totals, per-target counts, choke points) on ALL unique paths; `maxPathsPerTarget` (default 100) only limits the listed paths, and `summary.truncated` / `summary.listedPaths` report it. (d) `server/src/groundTruth.test.js` (`npm test`) asserts the three known paths, strict reachability, summary-vs-cap consistency, patch monotonicity, and that patching everything leaves no paths.
- D-016 Delivery: no zip files; Claude gives individual files or edits for the user to place in their local project.

## 6. Architecture
Server (`server/`, CommonJS, Express 4, port 5000)
- `src/graph.js`: loadScenario, validate, buildGraph (Graphology DirectedGraph, edge keys e1..eN), toCytoscape, stats
- `src/index.js`: API `/api/health`, `/api/scenario`, `/api/stats`, `/api/graph`, `/api/attack-paths` (`?localPivot=true` enables optional A1)
- `src/attackPaths.js`: `findAttackPaths(graph, scenario, options)` DFS over attacker states; returns `{options, summary, paths}`. Path = `{id, entry, target, risk, length, usesAssumption, nodes[], edges[] (edge keys), steps[]}`. Summary includes per-target counts and `chokePoints` (vulns on the most paths; preview of Stage 2 ranking).
- `src/pathsCheck.js`: `npm run paths` prints all paths (`-- --pivot` enables A1)
- `src/groundTruth.test.js`: `npm test` (node:test) ground-truth and what-if sanity tests
- `src/check.js`: `npm run check` validates the seed
- `data/enterprise-acme.json`: scenario + nodes + edges

Client (`client/`, Vite + React, ESM, port 5173)
- `src/App.jsx`: fetches `/api/graph` + `/api/stats`, creates the Cytoscape instance, graph overlays (toolbar: Zones / Force / Identity links / Fit, legend, `ZoneBands`), tabbed side panel (`RiskSummary`, `AttackPaths` with A1 toggle, target filter chips and step list, `Details`). Highlight classes: `onpath` + `faded` (selected path), `focus` + `nbr` + `dim` (selection), `idle` (users while identity links are hidden), `show` (identity edges made visible).
- `src/layout.js`: `runLayout(cy, "zones" | "force")`; zone mode returns the band rectangles (`zoneBoxes`) and fits the view to them. Zone labels in `ZONE_LABELS`.
- `src/graphStyle.js`: Cytoscape stylesheet and palette `C` (light theme; label = `data(display)` set in App.jsx)
- `src/styles.css`, `src/main.jsx`, `index.html`, `vite.config.js` (proxy)

Run: terminal 1 `cd server && npm start`; terminal 2 `cd client && npm install && npm run dev`; open http://localhost:5173

## 7. Milestones (Stage 1)
- [x] M1: monorepo, seed dataset, Graphology model, API
- [x] M2: React + Cytoscape graph view (click node shows vulns, click edge shows port/protocol)
- [x] M3: attack-path engine (entry -> critical assets; vulnerability-gated steps), API + highlight paths in UI (built; awaiting user run)
- [x] M4: demo polish (risk summary, choke points, path filters, light theme, zone bands, tabs); screenshots still to take
- [ ] M5: PPT + report material (architecture, data model, results on known paths)
- Stretch: MongoDB storage

## 8. Known Ground-Truth Attack Paths (checked by `npm test`)
Design intent in the seed. Verified in the sandbox after D-017, default strict mode (A1 off): 22 paths, all three critical assets reached (dc-01 12, db-01 8, db-02 2); all three paths below are found. Top choke points: SYN-2026-002 on mail-01 (20 of 22), SYN-2026-014 on ws-dev-01 (15), SYN-2026-005 (13). Highest-risk path: internet -> web-01 -> app-01 -> db-01 (0.551). With A1 on: 33 paths.
- internet -> web-01 (RCE) -> app-01 (hardcoded DB creds) -> db-01
- internet -> mail-01 -> workstation (client RCE) -> file-01 ... -> backup-01 (default creds) -> dc-01
- ws-dev-01 (SSH keys exposed, u-bob session) -> jump-01 (u-admin session, privesc) -> dc-01 / db-02

## 9. Session Log (newest first)
- Session 3 (2026-11-27): Evaluated the project against the abstract. Applied D-017 (uncapped summary, seed fix, A1 optional/off, ground-truth tests, README refresh). Client change: A1 checkbox default false and label says "Optional". Next: run UI, screenshots, M5.
- Session 2 (cont., 2026-11-26): User ran M3 and confirmed. Built M4 and three UI passes from user feedback: de-cluttered graph (zone layout, identity links hidden by default, neighbour highlighting), risk summary + choke points + path filters, light theme, then zone bands, label pills, identities tray, name+id labels, tabbed sidebar, 0-1 risk bars (D-015, D-016). New file `client/src/layout.js`. Server unchanged since M3. Next: user runs the latest UI, screenshots, then M5.
- Session 2 (2026-11-25): Resumed from this file. Built M3: `attackPaths.js`, `/api/attack-paths`, `pathsCheck.js`, UI path list + highlight; added D-013, D-014. Tested engine and API in the sandbox, client `vite build` passes. Not yet run on Windows. Highest-risk found: web-01 -> app-01 -> db-01 (0.298), mail-01 -> ws-fin-01 -> u-carol -> db-02 (0.287), mail-01 -> ws-hr-01 -> u-alice -> file-01 -> backup-01 -> dc-01 (0.223). Top choke point: SYN-2026-002 on mail-01 (21 of 23 paths).
- Session 1 (2026-11-25): Reviewed PDF, Q&A done, decisions D-001..D-009, built M1 and tested server.
- Session 1 (cont., 2026-11-25): Built M2 client (7 files), added D-010..D-012. Next: M3 attack-path engine.

## 10. Handoff Checklist
Before ending a session: update Sections 4, 5, 7, 8, 9; state exact next step; re-zip including this file.
