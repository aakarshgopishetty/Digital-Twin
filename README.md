# Cybersecurity Digital Twin

Digital twin of a simulated enterprise network: attack-path analysis, risk visualization, what-if mitigation simulation.
**Start every new chat by reading `PROJECT_STATE.md`.**

## Run (Windows 11, Node.js 18+ required)
```
# terminal 1 - backend
cd server
npm install
npm run check     # validates the seed data and prints a summary
npm test          # ground-truth tests for the attack-path engine
npm start         # http://localhost:5000

# terminal 2 - frontend
cd client
npm install
npm run dev       # http://localhost:5173
```
Endpoints: `/api/health`, `/api/scenario`, `/api/stats`, `/api/graph` (Cytoscape format), `/api/attack-paths` (add `?localPivot=true` for the optional assumption A1).
`npm run paths` prints the attack paths (`-- --pivot` enables A1).

## Layout
- `server/` Express + Graphology backend; `server/data/` scenario JSON seeds; `server/src/groundTruth.test.js` known-path tests
- `client/` React + Cytoscape.js frontend (zone layout, risk summary, choke points, path highlighting)
- `PROJECT_STATE.md` single source of truth for progress and decisions
