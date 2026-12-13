# Cloud IDE Platform

A real-time collaborative Cloud IDE built with React, Vite, Node.js, Socket.io, MongoDB Atlas, xterm.js, and Docker.

## Features
- Multi-file code editor with syntax highlighting (Python, JavaScript, C++)
- Real-time collaborative room syncing (`room:join`, `code:change`, `code:update`)
- Embedded live browser terminal (`@xterm/xterm`) with `WASM` / `DOCKER` runtime switcher
- Real-time RAM, CPU, and ping latency telemetry
- MongoDB Atlas persistence for coding rooms and files

## Tech Stack
- **Frontend:** React, Vite, Socket.io Client, `@xterm/xterm`
- **Backend:** Node.js, Express, Socket.io, Mongoose
- **Database:** MongoDB Atlas
- **Execution Sandbox:** Docker Engine

## Local Setup

### 1. Clone the Repository
```bash
git clone [https://github.com/joneskrishwin5-maker/cloud-ide-platform.git](https://github.com/joneskrishwin5-maker/cloud-ide-platform.git)
cd cloud-ide-platform
## Shared API & Socket Contract

### REST Endpoints
| Method | Route | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/rooms` | Create a new room with starter files |
| `GET` | `/api/rooms` | Fetch recent rooms |
| `GET` | `/api/rooms/:roomId` | Load room metadata and files |
| `PUT` | `/api/rooms/:roomId/files` | Save updated file contents |
| `POST` | `/api/rooms/:roomId/files` | Create a new file in a room |
| `DELETE` | `/api/rooms/:roomId/files/:fileName` | Delete a file from a room |

### Socket.io Events
**Client → Server**
- `room:join` → `{ roomId, username }`
- `code:change` → `{ roomId, fileName, content }`
- `code:run` → `{ roomId, language, code, mode }`

**Server → Client**
- `room:users` → `{ users: [{ id, username }] }`
- `code:update` → `{ fileName, content, senderId }`
- `terminal:output` → `{ stream: 'stdout' | 'stderr', data }`
- `terminal:telemetry` → `{ ramMb, cpuPercent, execTimeMs }`
- `terminal:exit` → `{ exitCode }`

## Git Workflow
1. Create a feature branch from `main` (e.g., `w2-fe-rooms-sync`).
2. Commit and push only to your feature branch.
3. Lead reviews, tests locally, and merges into `main`.