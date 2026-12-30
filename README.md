<div align="center">

# ⚡ Cloud IDE Platform

**Collaborative browser-based IDE with real-time rooms, MongoDB persistence, revision Replay, browser WASM mode, and isolated Docker execution for Python, JavaScript, and C++.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Sandbox-2496ED?style=for-the-badge&logo=docker&logoColor=white)

![Milestone](https://img.shields.io/badge/Milestone-week4--complete-success?style=flat-square)
![Commit](https://img.shields.io/badge/Main-e69c409-blue?style=flat-square)
![Runners](https://img.shields.io/badge/Runners-Docker%20%7C%20WASM%20(JS%2FPy)-orange?style=flat-square)

[Features](#-features) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [Sandbox](#-sandbox-specifications) • [API](#-rest-api-reference) • [Roadmap](#-roadmap--milestones)

</div>

---

## ✨ Features

| Category | What's Included |
| :--- | :--- |
| **🧑‍💻 Code Editor** | Monaco Editor (`@monaco-editor/react`) with a custom **`pure-black` theme**, multi-file tabs, Explorer file creation/deletion, and starter files (`main.py`, `index.js`, `app.cpp`) |
| **🎨 Pure-Black UI** | Unified pure-black design tokens (`theme.css`), dark scrollbars, aligned toolbar, Recent Rooms ribbon, terminal, and Replay drawer |
| **👥 Real-Time Rooms & Status** | Shareable `?room=<id>` sessions, **Recent Rooms** ribbon, **Clear History**, and live Socket.IO connectivity pills (`online` / `Connected` vs. `Offline`) with automatic reconnect |
| **💾 Persistence & Replay** | MongoDB room/file CRUD via Mongoose, automatic snapshot recording on save, and a slide-over **Revision History & Replay** drawer (latest 25 snapshots, file preview, and one-click restore with room broadcast) |
| **🐳 Docker Sandbox** | Isolated non-root Linux execution with live `stdout`/`stderr` streaming, exit-code coloring, `10 s` timeout, unified **Stop/Cancel**, startup orphan cleanup, and graceful Docker-down fallback |
| **🌐 Browser WASM Mode** | Run JavaScript and Python directly in the browser without Docker, with `[Running <file>]` headers, auto-scroll, and shared toolbar **Stop/Cancel** control |
| **📊 Live Telemetry** | Terminal bar reporting `RAM`, `CPU`, `Exec` time, and `Ping`, plus clear offline and Docker-unavailable feedback |

---

## 🏗️ Architecture

```text
+-----------------------------------------------------------------------+
|  BROWSER CLIENT  (React 19 + Vite 8)                                  |
|  +---------------------------+      +------------------------------+  |
|  |  Monaco Editor & Explorer |      |  xterm.js Terminal & WASM    |  |
|  |  (EditorPane.jsx)         |      |  (TerminalPane.jsx)          |  |
|  +-------------+-------------+      +--------------+---------------+  |
|                |                                   |                  |
|        roomApi.js (REST)                 socket.js (Socket.IO)        |
|        [VITE_BACKEND_URL]                [VITE_BACKEND_URL]           |
+----------------+-----------------------------------+------------------+
                 |                                   |
                 v                                   v
+----------------+-----------------------------------+------------------+
|  BACKEND SERVER  (Node.js + Express 5)                                |
|  +---------------------------+      +------------------------------+  |
|  |  REST API  (/api/*)       |      |  Socket.IO Bridge            |  |
|  |  Rooms, Replay & /health  |      |  (socketHandler.js)          |  |
|  +-------------+-------------+      +--------------+---------------+  |
|                |                                   |                  |
|                |                          containerManager.js         |
|                |                              (Dockerode)             |
+----------------+-----------------------------------+------------------+
                 |                                   |
                 v                                   v
+----------------+--------------+      +-------------+------------------+
|  MongoDB  (Mongoose 9)        |      |  Docker Sandbox                |
|  Rooms, Files & History       |      |  cloud-ide-sandbox (non-root)  |
|  (capped at 25 snapshots)     |      |  Python 3 | Node 20 | g++      |
+-------------------------------+      +--------------------------------+
```

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19`, Vite `8` (`8.4.2`), `@monaco-editor/react`, `@xterm/xterm`, `@xterm/addon-fit`, `socket.io-client` |
| **Backend** | Node.js, Express `5`, Socket.IO `4`, Mongoose `9`, Dockerode `5`, `cors`, `dotenv` |
| **Sandbox** | `node:20-bookworm-slim` with `python3`, `g++`, non-root `sandbox` user under `/workspace` |

<details>
<summary><b>📂 View Project Structure</b></summary>

```text
cloud-ide-platform/
├── backend/
│   ├── docs/
│   │   └── sandbox-qa.md                # Sandbox cleanup & fallback QA notes
│   ├── package.json
│   └── src/
│       ├── api/
│       │   └── routes.js                # Room, file, Replay & health REST endpoints
│       ├── models/
│       │   └── Room.js                  # Mongoose Room, File & History schemas
│       ├── sandbox/
│       │   └── containerManager.js      # Docker executeCode(), limits & orphan cleanup
│       ├── sockets/
│       │   └── socketHandler.js         # Real-time room, run, stop & terminal bridge
│       └── server.js                    # Express + Socket.IO entry point
├── docker/
│   └── Dockerfile.sandbox               # Non-root Python / Node / g++ image
├── frontend/
│   ├── .env.example                     # VITE_BACKEND_URL template
│   ├── package.json
│   └── src/
│       ├── components/
│       │   └── ReplayDrawer.jsx         # Revision History & Replay slide-over drawer
│       ├── editor/
│       │   └── EditorPane.jsx           # Monaco editor wrapper (pure-black theme)
│       ├── services/
│       │   ├── roomApi.js               # REST client helpers (VITE_BACKEND_URL)
│       │   └── wasmRunner.js            # Browser-side WASM execution runner
│       ├── shared/
│       │   └── socket.js                # Socket.IO client & auto-reconnect config
│       ├── terminal/
│       │   └── TerminalPane.jsx         # xterm.js output, WASM/Docker toggle & telemetry
│       ├── App.jsx                      # Workspace layout, live socket status & controls
│       └── main.jsx                     # App bootstrap (loads pure-black theme.css tokens)
└── README.md
```

</details>

---

## 🚀 Quick Start

> [!IMPORTANT]
> **Prerequisites:** Node.js (`npm`), a **MongoDB** URI (local or Atlas), and **Docker Desktop** (on Windows, select the **WSL 2** backend and keep Docker Desktop running for Docker execution). If Docker Desktop is stopped, the backend still boots cleanly on port `5000` (skipping orphan cleanup with a warning) and JavaScript/Python can still run in **WASM mode**.

### 1. Build the Sandbox Image

From the repository root:

```bash
docker build -f docker/Dockerfile.sandbox -t cloud-ide-sandbox docker
docker images cloud-ide-sandbox
```

### 2. Configure Environment Variables

**Backend — create `backend/.env`** (keep real `.env` files out of Git):

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
CLIENT_URL=http://localhost:5173
SANDBOX_IMAGE=cloud-ide-sandbox
SANDBOX_QUEUE_CONCURRENCY=2
```

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | HTTP and Socket.IO server port |
| `MONGO_URI` | *(unset — skips DB connect)* | MongoDB connection string for room persistence |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin for Express and Socket.IO |
| `SANDBOX_IMAGE` | `cloud-ide-sandbox` | Docker image name used for code execution |
| `SANDBOX_QUEUE_CONCURRENCY` | `2` | Maximum concurrent sandbox executions |

**Frontend — optional `frontend/.env` (from `frontend/.env.example`):**

```env
VITE_BACKEND_URL=http://localhost:5000
```

Both REST calls (`frontend/src/services/roomApi.js`) and Socket.IO (`frontend/src/shared/socket.js`) read `VITE_BACKEND_URL`, trim trailing slashes, and fall back to `http://localhost:5000`.

### 3. Start Backend & Frontend

Open two terminals from the repository root:

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm install
npm start
```

```bash
# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

### 4. Production Build Check (Frontend)

```bash
cd frontend
npm run build
```

### 5. Open & Verify

Visit **`http://localhost:5173/?room=test-101`** in two browser tabs side by side to check:
- Live room presence (`2 online • synced`) and terminal `• Connected` pill (both flip to `Offline` automatically when the backend stops and recover when it restarts).
- MongoDB persistence across page reloads and **Replay** snapshot preview/restore.
- Streaming **Docker** execution (plus **Stop** button / 10s timeout) and browser **WASM** execution.

> [!TIP]
> After running code in Docker mode, run `docker ps -a` to confirm ephemeral execution containers were cleaned up automatically.

---

## 🛡️ Sandbox Specifications

| Setting | Value |
| :--- | :--- |
| **Base Image** | `node:20-bookworm-slim` + `python3` + `g++` |
| **Starter Runners** | `main.py` (Python 3) • `index.js` (Node.js 20) • `app.cpp` (`g++`) |
| **Execution User** | Non-root `sandbox` user |
| **Working Directory** | `/workspace` |
| **Memory Limit** | `256 MB` |
| **CPU Limit** | `0.5 CPU` (capped at `50.0%` telemetry) |
| **Timeout** | `10 s` (streams timeout message, exits with code `124`) |
| **Stop / Cancel** | Toolbar **Stop** button sends `code:stop` / cancels active Docker or WASM runs |
| **Startup Cleanup** | Cleans up orphan containers on boot; skips with a warning if Docker daemon is unreachable |
| **Offline Handling** | Returns a Docker-offline error message and non-zero exit code if Docker is stopped |
| **QA Notes** | See [`backend/docs/sandbox-qa.md`](backend/docs/sandbox-qa.md) |

---

## 📡 REST API Reference

All routes are mounted under **`/api`**.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend and MongoDB readiness check (expanded in PR #17) |
| `POST` | `/api/rooms` | Create a room (optional `roomId`, `owner`, `files`; returns existing room if `roomId` already exists) |
| `GET` | `/api/rooms?limit=10` | List recent rooms (limit clamped `1–50`, excludes `history`) |
| `GET` | `/api/rooms/:roomId` | Load a room by `roomId` |
| `PUT` | `/api/rooms/:roomId/files` | Save all files (pushes previous state into `history`) |
| `POST` | `/api/rooms/:roomId/files` | Add a new file (`409` on duplicate filename) |
| `DELETE` | `/api/rooms/:roomId/files/:fileName` | Delete a file from a room |
| `GET` | `/api/rooms/:roomId/history` | List snapshot metadata (newest first; capped at `25` snapshots) |
| `GET` | `/api/rooms/:roomId/history/:snapshotId` | Preview a single snapshot's `files` |
| `POST` | `/api/rooms/:roomId/history/:snapshotId/restore` | Push current `files` into `history`, cap at `25`, and restore the selected snapshot |

---

## 🧭 Roadmap & Milestones

### ✅ Week 1 — Core Foundation
- PR `#1` (`lead-ws-bridge`), `fe-terminal`, PR `#2` (`fe-editor`), `be-api-rooms`, PR `#3` (`be-docker-sandbox`)

### ✅ Week 2 (`week2-complete` @ `49bce16`)
| PR | Branch | Summary |
| :--- | :--- | :--- |
| `#4` | `w2-lead-integration` | Room sync integration, `code:run` bridge, dynamic `roomId`, README & setup guide |
| `#5` | `w2-fe-rooms-sync` | Rooms API frontend integration & Save controls |
| `#6` | `w2-fe-run-terminal` | Terminal streaming & telemetry bar (`03253fb`) |
| `#7` | `w2-fe-next-task` | Recent Rooms bar, Clear History, delete icons & UI polish (`d1f0c4d`) |
| `#8` | `w2-be-api-ops` | MongoDB room persistence, file CRUD & optional `roomId` support (`30d4750`) |
| `#9` | `w2-be-exec-stream` | Docker `executeCode()` runner, 10s timeout, telemetry & Docker-off fallback (`49bce16`) |

### ✅ Week 3 — WASM, Replay & Execution Control
| PR | Branch | Summary |
| :--- | :--- | :--- |
| `#10` | `w3-docs-contracts` | Architecture doc block, setup README & contracts |
| `#11` | `w3-fe-wasm-mode` | Browser JS/Python WASM mode, `[Running <file>]` headers & auto-scroll |
| `#12` | `w3-be-sandbox-polish` | Timeout telemetry, non-zero exit fallback, stop handler & run metadata |
| `#13` | `w3-be-replay-api` | Snapshot list/preview/restore endpoints (`/history`, `/history/:id`, `/restore`) |
| `#14` | `w3-fe-replay-ui` | Revision History & Replay drawer UI, toolbar alignment & `onCodeChange` broadcast fix |
| `#15` | `w3-fe-stop-cancel` | Unified toolbar **Stop/Cancel** control for Docker & WASM runs |
| `#16` | — | Month 1 Mid Review Work Distribution Document |

### ✅ Week 4 & Pre-Review Polish (Current `main` @ `e69c409`)
| PR | Branch | Commit | Summary |
| :--- | :--- | :--- | :--- |
| `#17` | — | Merged | `/api/health` backend & MongoDB readiness check *(B1 follow-ups pending)* |
| `#18` | `w4-fe1-terminal-config` | `467c367` | Pure-black `TerminalPane.jsx` styling & shared `socket.js` backend URL config |
| `#19` | `w4-lead-theme-integration` | `4e6ff34` | Pure-black `theme.css` tokens/scrollbars & `App.jsx` workspace shell |
| `#20` | `w4-be2-sandbox-qa` | `769f91e` | Orphan container cleanup with Docker-down fallback & `backend/docs/sandbox-qa.md` |
| `#21` | `w4-fe2-editor-replay` | `6fb671a` (`af8cbf4`) | `frontend/.env.example`, `VITE_BACKEND_URL` in `roomApi.js`, pure-black `EditorPane.jsx` (custom `pure-black` Monaco theme) & `ReplayDrawer.jsx` |
| `#22` | `w5-fe2-status-fix` | `e69c409` (`3f22665`) | Live `socketConnected` toolbar pill (`Offline • <roomStatus>` when disconnected) & `reconnectionAttempts: Infinity` (`5s` max delay) |

### 📌 Remaining Pre-Final Follow-Ups
- **Backend 1:** Per-file content size cap on save routes, validation/restart-persistence test outputs, 25-snapshot pruning verification, and `backend/env.example` cleanup.
- **Backend 2 (optional):** Explicit `EPERM` handling in `isDaemonUnavailableError()` and `err?.message || err` in `socketHandler.js`.
- **Frontend (optional):** `Escape`-to-close / copy button and lazy-loading for `ReplayDrawer` (reducing the ~648 kB Vite bundle warning), plus updated screenshots.

---

## 🤝 Branching & PR Workflow

1. **Branch fresh from `main`:**
   ```bash
   git checkout main && git pull origin main
   git checkout -b <branch-name>
   ```
2. **Stay inside assigned files** and open a Pull Request into `main` rather than pushing directly to `main`.
3. **Include quick test output or screenshots** in the PR description for local review.
4. **Merge with "Create a merge commit"** (no squash merges) and **keep active Week 4+ branches undeleted** through Final Review so individual contributor history remains visible.

> [!NOTE]
> Branch convention: `w<week>-<area>-<feature>` (e.g., `w4-fe2-editor-replay`, `w5-fe2-status-fix`).

---

<div align="center">

**Cloud IDE Platform** • Built with React, Node.js, MongoDB & Docker  
*Current `main` baseline: `e69c409` (PR #22) • Prior milestone tag: `week2-complete` (`49bce16`)*

</div>