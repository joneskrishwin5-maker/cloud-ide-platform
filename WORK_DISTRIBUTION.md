# Work Distribution Document — Zaalima Development Internship

- **Organization:** Zaalima Development Pvt. Ltd.
- **Project Manager:** Mr. Santunu Badatya
- **Mentor Contact:** `mentor@zaalima.in`
- **Program Cycle:** Month 1 (Dec 8, 2026 – Jan 7, 2027) & Month 2 (Jan 8, 2027 – Feb 7, 2027)
- **Project 1 (Month 1):** Cloud IDE Platform
- **Repository:** https://github.com/joneskrishwin5-maker/cloud-ide-platform
- **Current `main` Baseline:** `e69c409` (PR #22 merged)
- **Team Lead:** Jones Krishwin J (`joneskrishwin5-maker`)
- **Team Size:** 5 members (4 active contributors, 1 inactive / zero commits)
- **Last Updated:** December 30, 2026 (Pre–Final Review Update — PRs #1–#22)

---

## 1. Team Roster & Activity Summary

| Name | GitHub Handle | Originally Assigned Role | Effective Role (Weeks 1–4) | Recorded PRs / Branches | Status |
| --- | --- | --- | --- | --- | --- |
| Jones Krishwin J | `joneskrishwin5-maker` | Team Lead & Integration | Team Lead, Integration, **Frontend 1 (W1–W3)** & **Week 4 Shell / F2 Editor–Replay & Status Fix** | `fe-terminal`, PR #1, #4, #6, #10, #11, #15, #16, #19, #21, #22 | Active |
| Evanjalin | None recorded in repository | Frontend 1 (Terminal / Execution) | Reassigned to Jones Krishwin J (W1–W3) and Kalpitha Likhith (W4 terminal/socket config) | 0 commits, no branch activity | Inactive (pending mentor review) |
| Kalpitha Likhith | `kalpithalikhith-web` | Frontend 2 (Editor / Rooms / Replay UI) | Frontend 2 (W1–W3) & **Week 4 Terminal/Socket Config (`w4-fe1-terminal-config`)** | PR #2, #5, #7, #14, #18 | Active |
| Naman Jain | `namanjainn27` | Backend 1 (APIs & Persistence) | Backend 1 (APIs & Persistence) | `be-api-rooms`, PR #8, #13, #17 | Active (B1 follow-ups pending) |
| Harish Konanki | `Harishkonanki45` | Backend 2 (Docker Sandbox) | Backend 2 (Docker Sandbox & QA) | PR #3, #9, #12, #20 | Active |

**Collective Team GitHub Activity:**
- **Month 1 Mid Review Check (Dec 10–22, 2026):** 13 consecutive commit days logged, meeting and exceeding the 10-day minimum within the 14 days prior to Mid Review.
- **Post–Mid Review Streak:** Active commit streak maintained through **Dec 29, 2026** (17 consecutive days from Dec 13–29, including PR #21 on Dec 28 and PR #22 on Dec 29; updated with this Dec 30 docs refresh).

---

## 2. Project 1 — Week-Wise Work Distribution & Reassignments (Cloud IDE Platform)

### Week 1 (SOP Schedule: Dec 8 – Dec 15, 2026) — Core Foundation — Completed
| Originally Assigned | Completed By | Deliverable | Branch / PR | Status |
| --- | --- | --- | --- | --- |
| Jones Krishwin J (Lead) | Jones Krishwin J | WebSocket bridge setup & integration scaffolding | `lead-ws-bridge` (PR #1) | Merged |
| Evanjalin (Frontend 1) | **Jones Krishwin J** | xterm.js `TerminalPane`, socket client & telemetry bar | `fe-terminal` | Reassigned & Merged |
| Kalpitha Likhith (Frontend 2) | Kalpitha Likhith | Code editor pane & New File feature in `App.jsx` | `fe-editor` (PR #2) | Merged |
| Naman Jain (Backend 1) | Naman Jain | Core room management backend APIs | `be-api-rooms` | Merged |
| Harish Konanki (Backend 2) | Harish Konanki | Sandboxed non-root Docker image (Python, Node.js, C++) & `dockerode` `containerManager` with queue and memory/network limits | `be-docker-sandbox` (PR #3) | Merged |

### Week 2 (SOP Schedule: Dec 16 – Dec 22, 2026) — Sync, Persistence & Streaming — Completed
| Originally Assigned | Completed By | Deliverable | Branch / PR | Status |
| --- | --- | --- | --- | --- |
| Jones Krishwin J (Lead) | Jones Krishwin J | Room sync integration, `code:run` bridge, dynamic `roomId`, README & setup guide | `w2-lead-integration` (PR #4) | Merged |
| Evanjalin (Frontend 1) | **Jones Krishwin J** | Terminal stdout/stderr streaming, exit banners & telemetry reset (`03253fb`) | `w2-fe-run-terminal` (PR #6) | Reassigned & Merged |
| Kalpitha Likhith (Frontend 2) | Kalpitha Likhith | Rooms API frontend integration, Save controls, recent rooms history & delete options, UI polish (`d1f0c4d`) | `w2-fe-rooms-sync` (PR #5), `w2-fe-next-task` (PR #7) | Merged |
| Naman Jain (Backend 1) | Naman Jain | Completed Week 2 room backend APIs & optional `roomId` handling in `POST /api/rooms` (`30d4750`) | `w2-be-api-ops` (PR #8) | Merged |
| Harish Konanki (Backend 2) | Harish Konanki | Streaming `executeCode` runner with 10s timeout, telemetry & Docker-off handling (`49bce16`) | `w2-be-exec-stream` (PR #9) | Merged |

### Week 3 (SOP Schedule: Dec 23 – Dec 29, 2026) — WASM, Replay & Execution Control — Completed
| Originally Assigned | Completed By | Deliverable | Branch / PR | Status |
| --- | --- | --- | --- | --- |
| Jones Krishwin J (Lead) | Jones Krishwin J | Architecture doc block, PR reviews/merges, Replay `onCodeChange` broadcast fix & Work Distribution Doc | `w3-docs-contracts` (PR #10), fix on PR #14, PR #16 | Merged |
| Evanjalin (Frontend 1) | **Jones Krishwin J** | Browser JS/Python WASM execution mode, `[Running <file>]` header, auto-scroll & toolbar Stop/Cancel control (Docker & WASM) | `w3-fe-wasm-mode` (PR #11), `w3-fe-stop-cancel` (PR #15) | Reassigned & Merged |
| Kalpitha Likhith (Frontend 2) | Kalpitha Likhith | Revision History & Replay drawer UI, API helpers & toolbar alignment | `w3-fe-replay-ui` (PR #14) | Merged |
| Naman Jain (Backend 1) | Naman Jain | Room snapshot Replay APIs (`/history`, `/history/:id`, `/restore`) | `w3-be-replay-api` (PR #13) | Merged |
| Harish Konanki (Backend 2) | Harish Konanki | Sandbox timeout telemetry, non-zero exit fallback, backend stop handler (`code:stop`, `terminal:stop`, `code:cancel`) & run metadata | `w3-be-sandbox-polish` (PR #12) | Merged |

### Week 4 & Pre-Review Updates (PRs #17–#22) — Pure-Black Theme, Env Config, Health, Sandbox QA & Live Status Fix
All active Week 4+ branches remain **undeleted** through Final Review for individual visibility, and PRs are merged via **Create a merge commit** (no squash merges). Note: In Week 4, Kalpitha executed the terminal/socket lane (`w4-fe1-terminal-config`) while Jones covered the open editor/replay lane (`w4-fe2-editor-replay`) and follow-up live socket status fix (`w5-fe2-status-fix`).

| PR | Branch | Owner | Week 4 Lane | Commit / Merge | Deliverable | Status |
| --- | --- | --- | --- | --- | --- | --- |
| #17 | — | Naman Jain (`namanjainn27`) | Backend 1 (B1) | Merged | Added `/api/health` endpoint for backend & MongoDB readiness checks | Partial (follow-ups pending) |
| #18 | `w4-fe1-terminal-config` | Kalpitha Likhith (`kalpithalikhith-web`) | Frontend 1 (F1) | `467c367` | Pure-black styling in `TerminalPane.jsx` & shared backend URL setup in `socket.js` | Merged |
| #19 | `w4-lead-theme-integration` | Jones Krishwin J (`joneskrishwin5-maker`) | Lead | `4e6ff34` | Added pure-black design tokens/scrollbars (`theme.css`); updated `main.jsx` & `App.jsx` shell (toolbar, Recent Rooms, Files sidebar) | Merged |
| #20 | `w4-be2-sandbox-qa` | Harish Konanki (`Harishkonanki45`) | Backend 2 (B2) | `769f91e` | Startup orphan container cleanup with graceful Docker-unavailable fallback (`containerManager.js`, `socketHandler.js`) & `backend/docs/sandbox-qa.md` | Merged |
| #21 | `w4-fe2-editor-replay` | Jones Krishwin J (`joneskrishwin5-maker`) | Frontend 2 (F2) | `6fb671a` (`af8cbf4`) | Added `frontend/.env.example` (`VITE_BACKEND_URL`), migrated `roomApi.js` from `VITE_API_URL` to `VITE_BACKEND_URL`, restyled `EditorPane.jsx` (custom `pure-black` Monaco theme) & `ReplayDrawer.jsx` | Merged |
| #22 | `w5-fe2-status-fix` | Jones Krishwin J (`joneskrishwin5-maker`) | Lead / F2 Polish | `e69c409` (`3f22665`) | Added live `socketConnected` state + `disconnect`/`connect_error` handling in `App.jsx` (`Offline • <roomStatus>` instead of fallback green `1 online`); set `reconnectionAttempts: Infinity` & `reconnectionDelayMax: 5000` in `socket.js` | Merged |

### Remaining Pre-Final Follow-Ups
- **Backend 1 (`namanjainn27`):** Per-file content size cap on save routes (keeping `{"success":false,"message":"..."}`), test outputs confirming route validation and persistence across a backend restart, confirmation that saving past 25 snapshots prunes the oldest entry, and cleaning up `backend/env.example` (no secrets).
- **Backend 2 (`Harishkonanki45`, optional polish):** Explicitly add `code === 'EPERM'` in `isDaemonUnavailableError()` (`backend/src/sandbox/containerManager.js`) and use `err?.message || err` in `setupSockets()` (`backend/src/sockets/socketHandler.js`).
- **Frontend 2 / Docs (optional polish):** Replay drawer `Escape`-to-close / copy button, lazy-loading `ReplayDrawer` to trim the Vite main chunk (`~648 kB`), and attaching final pure-black + populated Replay screenshots to `README.md`.

---

## 3. Inactive Member & Task Reassignment Record

- **Member:** Evanjalin (Frontend 1)
- **Repository Evidence:** Zero branches and zero commits recorded in `joneskrishwin5-maker/cloud-ide-platform` across Weeks 1–4.
- **Impact & Mitigation:** To prevent project delay, Weeks 1–3 Frontend 1 deliverables (`TerminalPane`, streaming run UI, WASM execution mode, and Stop/Cancel toolbar controls) were completed and merged by Team Lead Jones Krishwin J, and Week 4 terminal/socket updates were completed by Kalpitha Likhith (`w4-fe1-terminal-config`, PR #18).
- **Compliance Note:** Per Zaalima SOP v1.1 Sections 5.1, 6.1, and 6.2, this member is recorded as inactive pending mentor evaluation and cannot claim credit for completed deliverables. Active team members continue maintaining collective commit activity through the Final Review window.

---

## 4. Project 2 — Preliminary Role Allocation (Month 2: Jan 8 – Feb 7, 2027)

Project 2 selection will be confirmed after Month 1 Final Review. Allocation currently covers the four active contributors (to be updated if mentor assigns or reinstates a fifth active contributor):

| Member | Role Lane (Project 2) | Weekly Execution Scope |
| --- | --- | --- |
| Jones Krishwin J | Team Lead, Architecture & Frontend 1 | Repo/branch setup, integration, core real-time/execution UI, PR reviews & demo coordination |
| Kalpitha Likhith | Frontend 2 (UI & Flows) | Layout/components (W1), API & state integration (W2), core feature UI (W3), responsive polish & docs (W4) |
| Naman Jain | Backend 1 (APIs & Database) | Data models & CRUD APIs (W1), validation & persistence (W2), advanced endpoints (W3), QA & health checks (W4) |
| Harish Konanki | Backend 2 (Core Engine / Services) | Service/engine setup (W1), async/streaming logic (W2), hardening & edge cases (W3), restart/load QA (W4) |

---

## 5. Official Review Schedule & Compliance Notes

- **Week 1 & 2 Reviews:** **28 December 2026 – 05 January 2027** (code ready on `main`).
- **Week 3 & 4 Reviews + Final Project Review & Submission:** **06 January – 18 January 2027**.
- **Queries / Escalations:** `mentor@zaalima.in`.
- **Dedicated Team Channel:** Group chat (24-hour response expectation; 48 hours classifies a member as unresponsive).
- **Branching Policy:** Every active member commits to their own branch; Lead merges via PR **Create a merge commit** and keeps active Week 4+ branches **undeleted** through Final Review.