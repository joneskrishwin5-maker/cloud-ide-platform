# Backend 2 Sandbox QA Checklist (Week 4)

- **Branch:** `w4-be2-sandbox-qa`
- **Date:** 2026-12-27
- **Docker Engine:** `29.10.1` (Docker Desktop, image `cloud-ide-sandbox`)
- **Files modified/created:**
  - `backend/src/sandbox/containerManager.js` (added `cleanupOrphanedContainers()` and shared `isDaemonUnavailableError()` helper; verified `executeCode()` and `stopExecution()` resilience)
  - `backend/src/sockets/socketHandler.js` (triggers `cleanupOrphanedContainers()` inside `setupSockets(io)` with safe error handling; `code:run`, `code:stop`, `terminal:stop`, and `code:cancel` verified)
  - `backend/docs/sandbox-qa.md` (this QA checklist)
- **Untouched:** `backend/src/server.js`, `frontend/`, `backend/src/api/`, `backend/src/models/`, and `backend/package.json`.

## QA Results Summary

| # | Test Case | Scenario / Command | Observed Output | Queue & Cleanup | Status |
|---|---|---|---|---|---|
| 1 | Python infinite loop timeout | `executeCode({ roomId: 'qa-py-loop', language: 'python', code: 'while True: pass' })` | `exitCode: 124`, `timedOut: true`, `execTimeMs: 12036`, `onStderr`: `\r\nExecution timed out after 10 seconds.\r\n`, `5` telemetry events, final `{ ramMb: 4.69, cpuPercent: 50.89, execTimeMs: 11741 }`, `onExit` fired once with `124` | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 2 | Node.js infinite loop timeout | `executeCode({ roomId: 'qa-js-loop', language: 'javascript', code: 'while (true) {}' })` | `exitCode: 124`, `timedOut: true`, `execTimeMs: 11837`, `onStderr`: `\r\nExecution timed out after 10 seconds.\r\n`, `5` telemetry events, final `{ ramMb: 6.51, cpuPercent: 50.45, execTimeMs: 11591 }`, `onExit` fired once with `124` | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 3 | C++ compile error | `executeCode({ roomId: 'qa-cpp-err', language: 'cpp', code: 'int main() { return undeclared_var; }' })` | `exitCode: 1`, `timedOut: false`, `execTimeMs: 2246`, `g++` error streamed to `onStderr` (`error: 'undeclared_var' was not declared in this scope`), final telemetry `{ ramMb: 1.91, cpuPercent: 0, execTimeMs: 2038 }`, `onExit` fired once with `1` | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 4 | Two concurrent runs (`Promise.all`) | Simultaneous Python (`sleep(1.2)`) and JS (`setTimeout(1200)`) runs via `Promise.all` | Both completed in parallel: Python `exitCode: 0`, stdout `"py-start\npy-done\n"`, `execTimeMs: 3839`, final `{ ramMb: 0.64, cpuPercent: 0, execTimeMs: 3692 }`; JS `exitCode: 0`, stdout `"js-start\njs-done\n"`, `execTimeMs: 3864`, final `{ ramMb: 0.78, cpuPercent: 0, execTimeMs: 3693 }` | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 5 | Leftover container restart cleanup (`setupSockets` + direct) | (a) Create & start dangling container `/sandbox-qa-socket-orphan-1798356059986` labeled `cloud-ide.sandbox=true`, call `setupSockets({ on() {} })`. (b) Create & start `/sandbox-qa-orphan-1798356114531`, call `cleanupOrphanedContainers()` twice. | (a) Removed automatically on `setupSockets()`: `0` containers remaining. (b) First cleanup: `{ found: 1, removed: 1, failed: [], skipped: false }`; second (idempotent): `{ found: 0, removed: 0, failed: [], skipped: false }`. | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 6 | Stopped / unreachable Docker handling | Executed `cleanupOrphanedContainers()`, `executeCode()`, and `stopExecution()` (idle & in-flight) with `//./pipe/docker_engine` unreachable (`connect EPERM`) | `cleanupOrphanedContainers()` returned `{ found: 0, removed: 0, failed: [], skipped: true, error: 'Docker sandbox unavailable: ...' }` without crashing. `executeCode()` emitted clear stderr, zeroed telemetry `{ ramMb: 0, cpuPercent: 0, execTimeMs: 10 }`, and `onExit(1)` once. Idle `stopExecution()` returned `{ roomId: 'qa-docker-off', stopped: false }`. In-flight `stopExecution()` returned `stopped: true` with `onExit(130)`. | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |
| 7 | `docker ps -a` clean check | `docker ps -a --format "table {{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Labels}}"` | Zero containers present (`CONTAINER ID   NAMES   IMAGE   STATUS   LABELS` header only) | Clean | **PASS** |
| Bonus | Live stop/cancel (`stopExecution`) | Start Python `while True: pass` for `qa-stop-live`, call `stopExecution('qa-stop-live')` after `2s` | `stopResult: { roomId: 'qa-stop-live', executionRoomId: 'exec-1798356111048-94bae723', stopped: true }`, `exitCode: 130`, `timedOut: false`, `execTimeMs: 3481`, stderr `\r\nExecution stopped by user.\r\n`, final telemetry `{ ramMb: 4.29, cpuPercent: 50.19, execTimeMs: 3247 }`, `onExit` fired once with `130` | `pending: 0, active: 0`, tracked containers `[]` | **PASS** |

## Audit Notes
- **CPU limit confirmed live:** Infinite loops and the live stop test capped near `50%` CPU (`50.89%`, `50.45%`, `50.19%`), matching `NanoCpus: 500000000` (`0.5` CPU).
- **Restart cleanup without touching `server.js`:** `setupSockets(io)` in `backend/src/sockets/socketHandler.js` triggers `containerManager.cleanupOrphanedContainers()` asynchronously on startup/restart, force-removing any `cloud-ide.sandbox=true` container not tracked in `activeContainers` while safely logging and ignoring Docker-off errors.
- **Socket handlers:** `code:run`, `code:stop`, `terminal:stop`, and `code:cancel` wrap calls in `try/catch` and preserve all existing event names and payload fields.
- **Note on Test 6:** Verified against the real `dockerode` client with `//./pipe/docker_engine` unreachable (`connect EPERM`) so Docker Desktop remained up for live QA tests.
