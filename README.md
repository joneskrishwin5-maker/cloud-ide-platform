<div align="center">

# ⚡ Cloud IDE Platform

**Collaborative browser-based IDE with real-time rooms, MongoDB persistence, and isolated Docker execution for Python, JavaScript, and C++.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Sandbox-2496ED?style=for-the-badge&logo=docker&logoColor=white)

![Milestone](https://img.shields.io/badge/Milestone-week2--complete-success?style=flat-square)
![Commit](https://img.shields.io/badge/Baseline-49bce16-blue?style=flat-square)
![Languages](https://img.shields.io/badge/Runners-Python%20%7C%20JS%20%7C%20C%2B%2B-orange?style=flat-square)

[Features](#-features) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [Sandbox](#-sandbox-specifications) • [API](#-rest-api-reference) • [Roadmap](#-roadmap--milestones)

</div>

---

## ✨ Features

| Category | What's Included |
| :--- | :--- |
| **🧑‍💻 Code Editor** | Monaco Editor (`@monaco-editor/react`) with multi-file tabs, Explorer file creation/deletion, and starter files (`main.py`, `index.js`, `app.cpp`) |
| **👥 Real-Time Rooms** | Shareable `?room=<id>` sessions, live presence indicators (`online • synced`), **Recent Rooms** ribbon, and **Clear History** control |
| **💾 Persistence** | MongoDB room and file CRUD via Mongoose, automatic snapshot recording into `history` on save, and reload persistence |
| **🐳 Docker Sandbox** | Isolated non-root Linux execution with live `stdout`/`stderr` streaming in xterm.js, exit-code coloring, and automatic container cleanup |
| **📊 Live Telemetry** | Real-time terminal bar reporting `RAM`, `CPU`, `Exec` time, and `Ping`, plus clean Docker-offline error handling |

---

## 🏗️ Architecture

```text
+-----------------------------------------------------------------------+
|  BROWSER CLIENT  (React 19 + Vite 8)                                  |
|  +---------------------------+      +------------------------------+  |
|  |  Monaco Editor & Explorer |      |  xterm.js Terminal           |  |
|  |  (EditorPane.jsx)         |      |  (RAM / CPU / Exec / Ping)   |  |
|  +-------------+-------------+      +--------------+---------------+  |
|                |                                   |                  |
|        roomApi.js (REST)                 socket.js (Socket.IO)        |
+----------------+-----------------------------------+------------------+
                 |                                   |
                 v                                   v
+----------------+-----------------------------------+------------------+
|  BACKEND SERVER  (Node.js + Express 5)                                |
|  +---------------------------+      +------------------------------+  |
|  |  REST API  (/api/rooms)   |      |  Socket.IO Bridge            |  |
|  |  (routes.js)              |      |  (socketHandler.js)          |  |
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
|                               |      |  Python 3 | Node 20 | g++      |
+-------------------------------+      +--------------------------------+
```

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19`, Vite `8`, `@monaco-editor/react`, `@xterm/xterm`, `@xterm/addon-fit`, `socket.io-client` |
| **Backend** | Node.js, Express `5`, Socket.IO `4`, Mongoose `9`, Dockerode `5`, `cors`, `dotenv` |
| **Sandbox** | `node:20-bookworm-slim` with `python3`, `g++`, non-root `sandbox` user under `/workspace` |

<details>
<summary><b>📂 View Full Project Structure</b></summary>

```text
cloud-ide-platform/
├── backend/
│   ├── package.json
│   └── src/
│       ├── api/
│       │   └── routes.js                # Room & file CRUD REST endpoints
│       ├── models/
│       │   └── Room.js                  # Mongoose Room, File & History schemas
│       ├── sandbox/
│       │   └── containerManager.js      # Docker executeCode() engine & limits
│       ├── sockets/
│       │   └── socketHandler.js         # Real-time room & terminal bridge
│       └── server.js                    # Express + Socket.IO entry point
├── docker/
│   └── Dockerfile.sandbox               # Non-root Python / Node / g++ image
├── frontend/
│   ├── package.json
│   └── src/
│       ├── editor/EditorPane.jsx        # Monaco editor wrapper
│       ├── services/roomApi.js          # REST client helpers
│       ├── shared/socket.js             # Socket.IO client setup
│       ├── terminal/TerminalPane.jsx    # xterm.js output & telemetry bar
│       ├── App.jsx                      # Workspace layout & room controls
│       └── main.jsx                     # App bootstrap
└── README.md
```

</details>

---

## 🚀 Quick Start

> [!IMPORTANT]
> **Prerequisites:** Node.js (`npm`), a **MongoDB** URI (local or Atlas), and **Docker Desktop** (on Windows, select the **WSL 2** backend and keep Docker Desktop running while executing code).

### 1. Build the Sandbox Image

From the repository root:

```bash
docker build -f docker/Dockerfile.sandbox -t cloud-ide-sandbox docker
docker images cloud-ide-sandbox
```

### 2. Configure Environment Variables

Create **`backend/.env`** (keep `.env` out of Git):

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

### 4. Open & Verify

Visit **`http://localhost:5173/?room=test-101`** in two browser tabs side by side to check live room presence (`2 online • synced`), MongoDB persistence, and Docker code execution.

> [!TIP]
> After running code, run `docker ps -a` to confirm temporary execution containers were cleaned up automatically.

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
| **Offline Handling** | Returns a Docker-offline error message and non-zero exit code if Docker is stopped |
| **Cleanup** | Ephemeral execution containers are removed after each run |

---

## 📡 REST API Reference

All routes are mounted under **`/api`**.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check (`{ "status": "ok" }`) |
| `POST` | `/api/rooms` | Create a room (optional `roomId`, `owner`, `files`; returns existing room if `roomId` already exists) |
| `GET` | `/api/rooms?limit=10` | List recent rooms (limit clamped `1–50`, excludes `history`) |
| `GET` | `/api/rooms/:roomId` | Load a room by `roomId` |
| `PUT` | `/api/rooms/:roomId/files` | Save all files (pushes previous state into `history`) |
| `POST` | `/api/rooms/:roomId/files` | Add a new file (`409` on duplicate filename) |
| `DELETE` | `/api/rooms/:roomId/files/:fileName` | Delete a file from a room |

<details>
<summary><b>🔮 Planned Week 3 Replay API (In Progress — <code>w3-be-replay-api</code>)</b></summary>

- `GET /api/rooms/:roomId/history` — List snapshot metadata (newest first; capped at `25` snapshots)
- `GET /api/rooms/:roomId/history/:snapshotId` — Preview a single snapshot's `files`
- `POST /api/rooms/:roomId/history/:snapshotId/restore` — Push current `files` into `history`, cap at `25`, and restore the selected snapshot

</details>

---

## 🧭 Roadmap & Milestones

### ✅ Completed — Week 2 (`week2-complete` @ `49bce16`)

| PR | Branch | Summary |
| :--- | :--- | :--- |
| `#6` | `w2-fe-run-terminal` | Terminal streaming & telemetry bar (`03253fb`) |
| `#7` | `w2-fe-next-task` | Recent Rooms bar, Clear History, delete icons & UI polish (`d1f0c4d`) |
| `#8` | `w2-be-api-ops` | MongoDB room persistence, file CRUD & optional `roomId` support (`30d4750`) |
| `#9` | `w2-be-exec-stream` | Docker `executeCode()` runner, 10s timeout, telemetry & Docker-off fallback (`49bce16`) |

### 🚧 Active — Week 3

| Role | Branch | Focus |
| :--- | :--- | :--- |
| **Lead** | `w3-docs-contracts` | Setup `README.md`, API/WASM contracts, PR reviews & integration |
| **Backend 1** | `w3-be-replay-api` | Snapshot list/preview/restore endpoints + 25-snapshot cap |
| **Backend 2** | `w3-be-sandbox-polish` | Final timeout `Exec:` telemetry, `exec.inspect()` null fallback, Stop/Cancel & `filename` tags |
| **Frontend 1** | `w3-fe-replay-ui` | `Replay` history drawer + half-screen header wrapping fix |
| **Frontend 2** | `w3-fe-wasm-mode` | Browser-side `WASM` mode (JS Web Worker, Pyodide, C++ notice) + terminal auto-scroll |

---

## 🤝 Branching & PR Workflow

1. **Branch fresh from `main`:**
   ```bash
   git checkout main && git pull origin main
   git checkout -b <branch-name>
   ```
2. **Stay inside assigned files** and open a Pull Request into `main` rather than pushing directly to `main`.
3. **Include quick test output or screenshots** in the PR description for local review.
4. **Merge & clean up** via GitHub PR, then delete merged branches and prune local refs.

> [!NOTE]
> Looking for a specific branch convention? Use `w<week>-<area>-<feature>` (e.g., `w3-be-replay-api`, `w3-fe-replay-ui`).

---

<div align="center">

**Cloud IDE Platform** • Built with React, Node.js, MongoDB & Docker  
*Current stable tag: `week2-complete` (`49bce16`)*

</div>