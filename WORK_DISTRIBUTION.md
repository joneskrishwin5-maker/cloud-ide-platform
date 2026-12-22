# Work Distribution Document — Zaalima Development Internship

- **Organization:** Zaalima Development Pvt. Ltd.
- **Project Manager:** Mr. Santunu Badatya
- **Program Cycle:** Month 1 (Dec 8, 2026 – Jan 7, 2027) & Month 2 (Jan 8, 2027 – Feb 7, 2027)
- **Project 1 (Month 1):** Cloud IDE Platform
- **Repository:** https://github.com/joneskrishwin5-maker/cloud-ide-platform
- **Team Lead:** Jones Krishwin J (`joneskrishwin5-maker`)
- **Team Size:** 5 members (4 active contributors, 1 inactive / zero commits)
- **Last Updated:** December 22, 2026 (Pre–Mid Review Submission — Revised Task Allocation)

---

## 1. Team Roster & Activity Summary

| Name | GitHub Handle | Originally Assigned Role | Effective Role (Revised) | Commit Days (Dec 10–22) | Status |
| --- | --- | --- | --- | --- | --- |
| Jones Krishwin J | `joneskrishwin5-maker` | Team Lead & Integration | Team Lead, Integration & **Frontend 1 (Terminal / Execution)** | 13 days (Dec 10–22) — PR #1, #4, #6, #10, #11, #15 + `fe-terminal` | Active |
| Evanjalin | None recorded in repository | Frontend 1 (Terminal / Execution) | Reassigned to Jones Krishwin J | 0 days (0 commits, no branch activity) | Inactive (pending mentor review) |
| Kalpitha Likhith | `kalpithalikhith-web` | Frontend 2 (Editor / Rooms / Replay UI) | Frontend 2 (Editor / Rooms / Replay UI) | 4 days (Dec 10, 12, 15, 21) — PR #2, #5, #7, #14 | Active |
| Naman Jain | `namanjainn27` | Backend 1 (APIs & Persistence) | Backend 1 (APIs & Persistence) | 3 days (Dec 11, 15, 20) — `be-api-rooms`, PR #8, #13 | Active |
| Harish Konanki | `Harishkonanki45` | Backend 2 (Docker Sandbox) | Backend 2 (Docker Sandbox) | 3 days (Dec 10, 15, 20) — PR #3, #9, #12 | Active |

**Collective Team GitHub Activity (Month 1 Mid Review Check):** 13 consecutive commit days logged (Dec 10 – Dec 22, 2026), meeting and exceeding the minimum 10 commit days within the 14 days prior to Mid Review.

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
| Evanjalin (Frontend 1) | **Jones Krishwin J** | Terminal stdout/stderr streaming, exit banners & telemetry reset | `w2-fe-run-terminal` (PR #6) | Reassigned & Merged |
| Kalpitha Likhith (Frontend 2) | Kalpitha Likhith | Rooms API frontend integration, Save controls, recent rooms history & delete options, UI polish | `w2-fe-rooms-sync` (PR #5), `w2-fe-next-task` (PR #7) | Merged |
| Naman Jain (Backend 1) | Naman Jain | Completed Week 2 room backend APIs & optional `roomId` handling in `POST /api/rooms` | `w2-be-api-ops` (PR #8) | Merged |
| Harish Konanki (Backend 2) | Harish Konanki | Streaming `executeCode` runner with 10s timeout, telemetry & Docker-off handling | `w2-be-exec-stream` (PR #9) | Merged |

### Week 3 (SOP Schedule: Dec 23 – Dec 29, 2026) — WASM, Replay & Execution Control — Completed Ahead of Schedule
| Originally Assigned | Completed By | Deliverable | Branch / PR | Status |
| --- | --- | --- | --- | --- |
| Jones Krishwin J (Lead) | Jones Krishwin J | Architecture doc block, PR review/merges & Replay `onCodeChange` broadcast fix | `w3-docs-contracts` (PR #10), fix on PR #14 | Merged |
| Evanjalin (Frontend 1) | **Jones Krishwin J** | Browser JS/Python WASM execution mode, `[Running <file>]` header, auto-scroll & toolbar Stop/Cancel control (Docker & WASM) | `w3-fe-wasm-mode` (PR #11), `w3-fe-stop-cancel` (PR #15) | Reassigned & Merged |
| Kalpitha Likhith (Frontend 2) | Kalpitha Likhith | Revision History & Replay drawer UI, API helpers & toolbar alignment | `w3-fe-replay-ui` (PR #14) | Merged |
| Naman Jain (Backend 1) | Naman Jain | Room snapshot Replay APIs (`/history`, `/history/:id`, `/restore`) | `w3-be-replay-api` (PR #13) | Merged |
| Harish Konanki (Backend 2) | Harish Konanki | Sandbox timeout telemetry, non-zero exit fallback, backend stop handler (`code:stop`, `terminal:stop`, `code:cancel`) & run metadata | `w3-be-sandbox-polish` (PR #12) | Merged |

### Week 4 (SOP Schedule: Dec 30, 2026 – Jan 6, 2027) — Polish, QA, Deployment & Demo Prep — Planned
All active Week 4 branches will remain undeleted through Final Review for individual visibility, and PRs will be merged via merge commits (no squash merges).

| Member | Assigned Deliverable | Planned Branch | Status |
| --- | --- | --- | --- |
| Jones Krishwin J (Lead + Frontend 1) | Pure-black UI theme upgrade, keyboard shortcuts, missing-room URL handling, telemetry mode-switch guard, Replay file-list sync, deployment config & demo lead | `w4-jones-docs-distribution` / `w4-jones-ui-polish` | Planned |
| Kalpitha Likhith (Frontend 2) | Updated README with Week 3–4 features/screenshots, offline/error UI polish, narrow-screen spacing, Replay drawer lazy-loading | `w4-kalpitha-polish-docs` | Planned |
| Naman Jain (Backend 1) | Restart persistence verification, payload/input validation on room & snapshot endpoints, server health-check endpoint | `w4-naman-api-qa` | Planned |
| Harish Konanki (Backend 2) | Orphan container cleanup on restart, concurrent run timeout/limit verification, Docker-unavailable fallback QA | `w4-harish-sandbox-qa` | Planned |
| Evanjalin (Frontend 1) | No deliverables assigned unless confirmed active by mentor | None | Suspended / Inactive |

---

## 3. Inactive Member & Task Reassignment Record

- **Member:** Evanjalin (Frontend 1)
- **Repository Evidence:** Zero branches and zero commits recorded in `joneskrishwin5-maker/cloud-ide-platform` across Weeks 1–3 (Dec 10 – Dec 22, 2026).
- **Impact & Mitigation:** To prevent project delay, all assigned Frontend 1 deliverables (`TerminalPane`, streaming run UI, WASM execution mode, and Stop/Cancel toolbar controls) were completed and merged by Team Lead Jones Krishwin J ahead of schedule.
- **Compliance Note:** Per Zaalima SOP v1.1 Sections 5.1, 6.1, and 6.2, this member is recorded as inactive pending mentor evaluation and cannot claim credit for completed Frontend 1 work. Active team members will maintain collective daily commits through the Final Review window.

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

## 5. Communication & Compliance Notes

- **Dedicated Channel:** Team group chat (24-hour response expectation; 48 hours classifies a member as unresponsive).
- **Branching Policy:** Every active member commits to their own branch; Lead merges via PR merge commits.
- **Mentor Clarification Pending:** Exact Month 1 Final Review window (SOP lists Jan 5–10 in Section 3.2 and Jan 7–15 in Section 3.2.1 / Reminder #8).