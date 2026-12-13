<div align="center">

# ⚡ Cloud IDE Platform

**A real-time collaborative browser IDE featuring live multi-user code sync, an embedded terminal, and isolated containerized code execution.**

<p>
  <img src="https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socketdotio&logoColor=white" alt="Socket.io" />
  <img src="https://img.shields.io/badge/MongoDB_Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
</p>

</div>

---

## 📖 About the Project

**Cloud IDE Platform** eliminates local environment setup by bringing a full-stack coding workspace directly into the browser. Developers can create or join shareable rooms (`?room=<id>`), edit multiple files together in real time, and run Python, JavaScript, or C++ code inside isolated execution sandboxes with live terminal output and resource telemetry.

---

## ✨ Key Features

- **Multi-File Collaborative Workspace:** Create, switch, and edit Python, JavaScript, and C++ files in a VS Code-style tabbed layout with automatic language detection.
- **Real-Time Room Sync:** Instant keystroke mirroring and live online user presence across connected browser sessions powered by Socket.io rooms.
- **Embedded Browser Terminal:** Integrated `@xterm/xterm` shell with live `stdout`/`stderr` streaming and responsive pane resizing.
- **Dual Execution Runtime (`WASM` / `DOCKER`):** Switch rooms dynamically between client-side WebAssembly mode and isolated server-side Docker containers.
- **Live System Telemetry:** Real-time visibility into container RAM usage, CPU load, execution time, and WebSocket ping latency.
- **Cloud Persistence:** Room states and source files saved to MongoDB Atlas for seamless reload and recovery.
- **Session Replay *(Planned)*:** Time-travel playback to review coding sessions step by step.

---

## 🏗️ How It Works

```text
┌───────────────────────────┐       WebSockets & REST       ┌────────────────────────────┐
│     React + Vite IDE      │ ◄───────────────────────────► │   Node.js + Express API    │
│  (Editor + xterm.js UI)   │                               │  (Socket.io Room Manager)  │
└───────────────────────────┘                               └───────┬────────────┬───────┘
                                                                    │            │
                                                                    ▼            ▼
                                                            ┌──────────────┐ ┌──────────────────────┐
                                                            │ MongoDB Atlas│ │   Docker Sandbox     │
                                                            │ Rooms & Files│ │  (Python / JS / C++) │
                                                            └──────────────┘ └──────────────────────┘
```
## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, Vite, Socket.io Client, `@xterm/xterm`, `@xterm/addon-fit` |
| **Backend** | Node.js, Express, Socket.io |
| **Database** | MongoDB Atlas, Mongoose |
| **Execution Sandbox** | Docker Engine, WebAssembly (WASM) |
