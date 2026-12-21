# Heartbeat Monitor

A lightweight dead-man's switch for scheduled jobs. Create a monitor for any cron job, backup, or worker, call its unique ping URL when the job succeeds, and watch a live dashboard tell you whether the job is **up**, **late**, or **down**.

No background scheduler or stored status field is required: status is calculated from the job's last ping and its schedule every time the API reads it, so there is nothing to drift out of date.

## Live Demo

- **Dashboard:** https://uptime-pulse-six.vercel.app
- **API health check:** https://uptime-pulse-zdx9.onrender.com/api/health

The app runs on free hosting (Vercel, Render, MongoDB Atlas). The Render API is free and sleeps after 15 minutes of no use. The first request can take about 50 seconds. Wait for it to wake up.

## Features

- **Job management** — create, list, view, update, pause/resume, and delete monitored jobs.
- **Ping endpoint** — one private token URL per job that accepts both `GET` and `POST` (handy for cron, `curl`, uptime tools, and scripts).
- **Computed status** — `pending`, `up`, `late`, `down`, and `paused` are derived on read from `lastPingAt` (or `createdAt` before the first ping), the interval, and the grace period.
- **Live dashboard** — React UI refreshes the job list every 10 seconds, and an open detail panel refreshes its recent pings after each successful poll.
- **Job detail panel** — copy-ready ping URL, ready-made `curl` snippet, timing facts, and the 20 most recent pings newest-first.
- **Clear validation** — inline field errors in the form and consistent `{ error, details }` JSON errors from the API.
- **Demo simulator** — a small bash script that sends periodic pings so you can watch a job change state without wiring up a real cron job.
- **Responsive layout** — the table turns into stacked cards on small screens.

## Screenshots

Desktop dashboard with every status state (**Pending**, **Late**, **Paused**, **Down**, **Up**) and the job detail panel open:

![Desktop dashboard showing six monitored jobs and the Nightly database backup detail panel](docs/screenshots/dashboard-desktop.png)

<p align="center">
  <img src="docs/screenshots/dashboard-mobile.png" alt="Mobile dashboard with stacked job cards and the open job detail panel" width="320" />
</p>

> The screenshots use seeded demo data. Run `demo/simulate-job.sh` from the Demo script section to watch statuses change live.

## Tech stack

| Layer | Tools |
| --- | --- |
| Server | Node.js (>= 18), Express 5, Mongoose 9, MongoDB, CORS, dotenv |
| Client | React 19, Vite 8, plain CSS |
| Tests | Jest 30, Supertest, mongodb-memory-server |

## Application architecture

Heartbeat Monitor is a two-process MERN application: a React single-page app talks to an Express REST API over HTTP, and the API is the only process that talks to MongoDB.

```text
Browser (React + Vite, port 5173)
        │  fetch JSON over HTTP
        ▼
Express API (Node.js, port 5000)
  routes → middleware/validation → controllers → Mongoose models/services
        │
        ▼
MongoDB (jobs and pings collections)

Cron job, script, or demo/simulate-job.sh
        │  GET/POST /ping/:token
        └──────────────────────────────▲
                                       │
                              Express API (port 5000)
```

Request flow:

1. `client/src/api/jobsApi.js` is the only place the React app calls the API. Each function sends a `fetch` request and turns non-2xx responses or network failures into readable `Error` messages.
2. Express (`server/src/app.js`) enables CORS, parses JSON, then sends `/api/jobs` requests to the job routes and `/ping` requests to the ping routes.
3. Validation middleware (`validateJob.js`) checks create/update payloads before controllers run; controllers use Mongoose models (`Job`, `Ping`) and the status service to read or write MongoDB.
4. `jobController.js` shapes every job response on read, adding `pingUrl`, a freshly calculated `status`, and `nextDeadline`; no status is stored in the database.
5. Unmatched routes and thrown errors go to the central error handler, which returns consistent `{ "error": "..." }` JSON (and `details` for validation failures).
6. The dashboard loads the job list once, polls `GET /api/jobs` every 10 seconds, and refreshes an open detail panel after each poll. User actions update React state from the API response without waiting for the next poll.

Data model: one `Job` document can have many `Ping` documents. Each `Ping` stores a `jobId` reference, and deleting a job also deletes all of its pings.

## Project structure

```text
heartbeat-monitor/
├── client/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── api/jobsApi.js            # All fetch calls to the API
│   │   ├── components/
│   │   │   ├── JobDetail.jsx         # Ping URL, curl snippet, ping history
│   │   │   ├── JobForm.jsx           # Add-job form with inline validation
│   │   │   ├── JobTable.jsx          # Job rows and actions
│   │   │   └── StatusBadge.jsx       # Colored status pill
│   │   ├── utils/formatTime.js       # Shared date/relative-time formatting
│   │   ├── App.jsx                   # Page state, polling, and actions
│   │   ├── App.css                   # Theme and responsive layout
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── demo/
│   └── simulate-job.sh               # Sends periodic pings from the terminal
├── docs/
│   └── screenshots/
│       ├── dashboard-desktop.png     # Desktop dashboard with detail panel
│       └── dashboard-mobile.png      # 390px mobile layout
├── server/
│   ├── src/
│   │   ├── config/db.js              # MongoDB connection
│   │   ├── controllers/
│   │   │   ├── jobController.js      # Job CRUD and response shaping
│   │   │   └── pingController.js     # Records pings
│   │   ├── middleware/
│   │   │   ├── errorHandler.js       # JSON 404s and central error responses
│   │   │   └── validateJob.js        # Create/update validation and whitelisting
│   │   ├── models/
│   │   │   ├── Job.js                # Job schema and ping-token generation
│   │   │   └── Ping.js               # Ping history schema
│   │   ├── routes/
│   │   │   ├── jobRoutes.js
│   │   │   └── pingRoutes.js
│   │   ├── services/statusService.js # Deadline and status calculations
│   │   ├── app.js                    # Express app wiring
│   │   └── server.js                 # Startup: connect DB, then listen
│   ├── tests/
│   │   ├── jobs.api.test.js          
│   │   └── statusService.test.js
│   ├── .env.example
│   └── package.json
└── README.md
```

## Prerequisites

- **Node.js 18 or newer** and npm (developed and verified on Node 22.20.0).
- **MongoDB** — either a local server (for example `mongodb://127.0.0.1:27017/heartbeat-monitor`) or a hosted cluster such as MongoDB Atlas.
- **curl** — used by the demo script and shown in the dashboard's copy-ready snippet.
- On Windows, the demo script runs in **Git Bash**, WSL, or any bash shell.

## Setup and run

The server and client run as two processes. Open two terminals from the project root.

### 1. Start the API

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env` if your MongoDB is not at the default address, then start the server:

```bash
# Development (auto-restarts on file changes)
npm run dev

# Or plain Node
npm start
```

You should see:

```text
MongoDB connected: 127.0.0.1
Heartbeat Monitor API running at http://localhost:5000
```

Quick check: <http://localhost:5000/api/health> returns `{"status":"ok"}`.

> On Windows Command Prompt, use `copy .env.example .env` instead of `cp`. If you use Git Bash, `cp` works as shown.

### 2. Start the dashboard

In a second terminal:

```bash
cd client
npm install
cp .env.example .env
npm run dev
```

Vite prints the local URL, normally <http://localhost:5173>. Open it in your browser. The client reads the API address from `VITE_API_URL`, which defaults to `http://localhost:5000`.

### Production build

```bash
cd client
npm run build     # outputs static files to client/dist
npm run preview   # serves the production build locally
```

The API can be run in production with `NODE_ENV=production npm start` from `server/`. The client is a static bundle, so `client/dist` can be hosted on any static host; point `VITE_API_URL` at the public API URL before building.

## Environment variables

### `server/.env`

| Variable | Default / example | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | Port the Express API listens on. |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/heartbeat-monitor` | MongoDB connection string. Required; the server refuses to start without it. |
| `BASE_URL` | `http://localhost:5000` | Public base URL used to build each job's `pingUrl`. Change this when the API is hosted somewhere else. |

### `client/.env`

| Variable | Default / example | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000` | Base URL of the API, baked in at build time. |

## How status works

Every job has an interval and a grace period, both in whole minutes. For each API read, the server computes:

```text
reference     = lastPingAt if the job has ever pinged, otherwise createdAt
deadline      = reference + intervalMinutes
graceDeadline = deadline + graceMinutes
```

The status is then:

| Status | When | Dashboard color |
| --- | --- | --- |
| `paused` | `isPaused` is `true` | Grey |
| `pending` | Not paused, no ping yet, and `now <= deadline` | Blue |
| `up` | Not paused, has pinged, and `now <= deadline` | Green |
| `late` | `deadline < now <= graceDeadline` | Yellow |
| `down` | `now > graceDeadline` | Red |

Notes:

- `nextDeadline` is always `reference + intervalMinutes`; the grace period only delays when the job becomes `down`.
- Pinging a paused job still records the ping and updates `lastPingAt`, but the job stays `paused` until it is resumed.
- Jobs created with the same API call are evaluated against one shared `now`, so a list response is internally consistent.
- Because status is computed on read, there is no cron or timer inside the app that needs to run.

## API reference

Base URL: `http://localhost:5000` (configurable). All `/api/*` responses are JSON. Errors have the shape `{ "error": "message" }`; validation errors add `"details": ["...", "..."]`.

### Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check: `{"status":"ok"}`. |
| `POST` | `/api/jobs` | Create a job. Returns `201` with the job including `pingUrl`, `status`, and `nextDeadline`. |
| `GET` | `/api/jobs` | List all jobs, newest first, each with computed `status` and `nextDeadline`. |
| `GET` | `/api/jobs/:id` | Get one job plus its 20 newest pings in `pings`. |
| `PUT` | `/api/jobs/:id` | Update any of `name`, `intervalMinutes`, `graceMinutes`. At least one is required. |
| `PATCH` | `/api/jobs/:id/pause` | Toggle `isPaused` on or off. |
| `DELETE` | `/api/jobs/:id` | Delete the job and all of its ping history. |
| `GET` or `POST` | `/ping/:token` | Record a ping for the job that owns the token. Returns `{"ok":true}`. |

### Job fields

Request fields for create/update (any other field is ignored):

| Field | Type | Rules | Default |
| --- | --- | --- | --- |
| `name` | string | Trimmed; 2–60 characters. Required on create. | — |
| `intervalMinutes` | integer | 1–10080 (7 days). Required on create. | — |
| `graceMinutes` | integer | 0–1440 (24 hours). | `5` |

Server-managed fields returned by the API (never accepted from clients):

| Field | Meaning |
| --- | --- |
| `_id` | MongoDB id. |
| `pingToken` | Random 24-character hex token generated at creation. |
| `isPaused` | Whether monitoring is paused. |
| `lastPingAt` | Timestamp of the most recent ping, or `null`. |
| `pingUrl` | Full ping URL built from `BASE_URL` and `pingToken`. |
| `status` | Computed status: `pending`, `up`, `late`, `down`, or `paused`. |
| `nextDeadline` | Computed next deadline timestamp. |
| `createdAt`, `updatedAt` | Mongoose timestamps. |

### Examples

Create a job:

```bash
curl -fsS -X POST http://localhost:5000/api/jobs \
  -H "Content-Type: application/json" \
  -d '{"name":"Nightly backup","intervalMinutes":60,"graceMinutes":5}'
```

Example response (`201`):

```json
{
  "_id": "665f1c2a9b3e4d5f6a7b8c9d",
  "name": "Nightly backup",
  "intervalMinutes": 60,
  "graceMinutes": 5,
  "pingToken": "856440b34e60ce865c3877eb",
  "isPaused": false,
  "lastPingAt": null,
  "createdAt": "2026-12-19T12:00:00.000Z",
  "updatedAt": "2026-12-19T12:00:00.000Z",
  "pingUrl": "http://localhost:5000/ping/856440b34e60ce865c3877eb",
  "status": "pending",
  "nextDeadline": "2026-12-19T13:00:00.000Z"
}
```

Send a ping (either method works):

```bash
curl -fsS "http://localhost:5000/ping/856440b34e60ce865c3877eb"
# {"ok":true}

curl -fsS -X POST "http://localhost:5000/ping/856440b34e60ce865c3877eb"
```

List jobs, inspect one, update, pause, delete:

```bash
curl -fsS http://localhost:5000/api/jobs
curl -fsS http://localhost:5000/api/jobs/665f1c2a9b3e4d5f6a7b8c9d
curl -fsS -X PUT http://localhost:5000/api/jobs/665f1c2a9b3e4d5f6a7b8c9d \
  -H "Content-Type: application/json" \
  -d '{"intervalMinutes":30,"graceMinutes":10}'
curl -fsS -X PATCH http://localhost:5000/api/jobs/665f1c2a9b3e4d5f6a7b8c9d/pause
curl -fsS -X DELETE http://localhost:5000/api/jobs/665f1c2a9b3e4d5f6a7b8c9d
```

### Errors

| Status | When |
| --- | --- |
| `400` | Invalid body, malformed JSON, invalid job id (`Invalid job id`), or empty update. Validation errors include `details`. |
| `404` | Unknown job id, unknown ping token (`Unknown ping token`), or unknown route. |
| `500` | Unexpected server failure; logs on the server, returns `{"error":"Internal server error"}` to clients without stack traces. |

Example validation response:

```json
{
  "error": "Validation failed",
  "details": [
    "Name must be between 2 and 60 characters",
    "Interval must be a whole number between 1 and 10080"
  ]
}
```

## Demo script

`demo/simulate-job.sh` sends periodic heartbeats to a ping URL so you can watch a job change state in the dashboard.

### Usage

```text
demo/simulate-job.sh <ping-url> [interval-seconds] [ping-count]
```

| Argument | Required | Default | Meaning |
| --- | --- | --- | --- |
| `ping-url` | Yes (or `PING_URL` env var) | — | Full ping URL copied from the job detail panel. |
| `interval-seconds` | No | `60` | Seconds between pings (whole number, at least 1). |
| `ping-count` | No | `0` | Number of pings to send; `0` runs until Ctrl+C. |

`-h` / `--help` prints usage. The script only needs `bash` and `curl`, and works in Git Bash on Windows.

### Walkthrough

1. Start the API and dashboard, then create a job in the **Add a job** form — for example **Demo cron job**, interval **1** minute, grace **1** minute.
2. Click **View** on that row and click **Copy** to copy its ping URL, or copy the `curl` snippet shown.
3. Run the simulator from the project root (quote the URL in bash):

   ```bash
   ./demo/simulate-job.sh "http://localhost:5000/ping/<token>" 10
   ```

   If the script is not executable in your shell, run `bash demo/simulate-job.sh ...`. Each tick prints a timestamped `Ping N: OK (HTTP 200)` line.
4. Within 10 seconds the dashboard poll updates the job to **Up** (green), the last-ping column changes to "just now", and the detail panel's **Recent pings** list fills in.
5. Press **Ctrl+C** in the simulator and wait past the interval plus grace (for a 1-minute interval with 1-minute grace, about 2 minutes). The job turns **Late** (yellow) at the interval and **Down** (red) after the grace period ends.
6. Start the simulator again and the job returns to **Up**.

To send a fixed number of pings and exit:

```bash
./demo/simulate-job.sh "http://localhost:5000/ping/<token>" 5 3
```

The script exits `0` when every requested ping succeeds (or when stopped cleanly with Ctrl+C), and `1` for invalid arguments, missing `curl`, or any failed ping. A bad token returns HTTP `404` and is reported as a failed ping.

## Testing and verification

### Server test suite

```bash
cd server
npm test
```

The suite uses Jest, Supertest, and `mongodb-memory-server`, so it does not need a running local MongoDB. The first run may download a MongoDB binary for the in-memory server, which requires network access. Current suites:

- `tests/jobs.api.test.js` — CRUD, validation, pause toggling, ping recording and history, error handling. It also has a boundary test for the interval and grace minutes.
- `tests/statusService.test.js` — deadline and status calculations for every state and boundary.

Result at time of writing: **36 of 36 tests pass** across both suites.

### Client build

```bash
cd client
npm run build
```

Vite builds 22 modules into `client/dist`.

### Manual end-to-end check

The UI was verified in a real headless Chromium session against a live API, covering the empty state, inline validation, creating a job, the 10-second refresh, ping URL copy, the `curl` snippet, `GET` and `POST` pings, pause/resume, pings to paused jobs, delete confirmation cancel/accept, API error and Retry states, all five status badge colors, and a 390px mobile layout with no horizontal overflow. There is no separate automated frontend test suite.

## AI development experience (Code0)
I used the Code0 VS Code extension on this repository to understand the status engine, review a responsive CSS bug fix, add an API boundary test, and trace the create-job request from React through Express to MongoDB. I treated Code0's output as a starting point: I read every affected file, ran the server tests and client build, and checked the UI at desktop and mobile widths before accepting any change.

### 1. Understanding computed status

- **What I asked Code0:** How a job's status is calculated, where `statusService.js` is called, and why status is not stored in MongoDB.
- **How Code0 helped:** It explained that `getNextDeadline` uses `lastPingAt` (or `createdAt` before the first ping) plus `intervalMinutes`, and that `getJobStatus` checks `isPaused` first, then `pending`/`up` before the deadline, then `late` inside the grace window, then `down`. It also showed that `buildJobResponse` adds `status` and `nextDeadline` on every read, so no status is stored.
- **How I verified it:** I traced `getJobStatus` and `getNextDeadline` in `server/src/services/statusService.js` and their use in `server/src/controllers/jobController.js`, then ran `cd server && npm test` (35/35 passing at that time).
- **Outcome:** Confirmed that status is computed on every read from `lastPingAt`/`createdAt`, interval, and grace, so there is no background scheduler or stale status field.

### 2. Reviewing the mobile form layout fix

- **What I asked Code0:** To analyze the recent mobile form gap fix and explain the blank gap above the Add job button at 390px.
- **How Code0 helped:** It found that `flex: 1 1 320px` on `.form-hint` sets a width on desktop, but the media query switches `.form-footer` to `flex-direction: column`, so the 320px becomes a height. The hint text fills only the first line, which leaves about 300px of blank space. It agreed that `.form-hint { flex: none }` inside the media query is the smallest fix.
- **How I verified it:** I inspected the responsive rule in `client/src/App.css`, confirmed the hint height at 390px in the browser, ran `cd client && npm run build`, and re-captured `docs/screenshots/dashboard-mobile.png` (no horizontal overflow).
- **Outcome:** Confirmed the `flex: none` fix is minimal. The mobile layout renders without the gap, and the desktop layout is not changed.

### 3. Adding a boundary validation test

- **What I asked Code0:** To add a Supertest test for the maximum and minimum accepted values of `intervalMinutes` and `graceMinutes`.
- **How Code0 helped:** It added one test to `server/tests/jobs.api.test.js` in the existing style. The test sends `intervalMinutes` 1 and 10080 and `graceMinutes` 0 and 1440, and checks status 201, the saved values, and `Job.countDocuments()`. It explained that this protects the inclusive range check in `validateJob.js` and the matching bounds in `Job.js`.
- **How I verified it:** I read the test and its assertions. I ran `cd server && npm test` and all 36 tests passed (35 before). I did not do the optional check that lowers a limit in `validateJob.js`.
- **Outcome:** Added a test in `server/tests/jobs.api.test.js` that covers boundary acceptance. No existing tests were changed or weakened.

### 4. Tracing the create-job flow

- **What I asked Code0:** To trace a create-job request from the React form through Express to MongoDB and back, including status codes and stored vs computed fields.
- **How Code0 helped:** It traced the path from `JobForm.jsx` local validation to `createJob` in `jobsApi.js`, then `validateCreateJob` in `validateJob.js` (which trims the name and strips fields clients must not set), then `createJob` in `jobController.js`, which saves with `Job.create` and returns 201. Bad input returns 400 with `details`. It separated stored fields from the computed `pingUrl`, `status`, and `nextDeadline`.
- **How I verified it:** I checked the trace against the code and the API reference in the README. I created jobs through the API and dashboard and confirmed the response has `pingUrl`, `status`, and `nextDeadline`.
- **Outcome:** Confirmed the full request path and the difference between stored fields and computed response fields.

Across these tasks, Code0 was most useful for reading unfamiliar Express and Mongoose code and for writing a small test in the existing style. I treated its suggestions critically and validated every change with tests, a production build, and browser checks.

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `MONGODB_URI is missing` on server start | Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`. |
| `Could not start server:` followed by a connection error | MongoDB is not running or the URI is wrong. Start MongoDB locally or use an Atlas connection string. |
| Dashboard shows "Cannot reach the API" | Start the server on port 5000, or set `VITE_API_URL` in `client/.env` to the API address and restart Vite. |
| Dashboard loads but requests fail with CORS/network errors | Make sure the browser is hitting the API URL from `VITE_API_URL` and that it is reachable from your machine. The API enables CORS for all origins by default. |
| Copied ping URL points to the wrong host | Set `BASE_URL` in `server/.env` to the public address of the API and restart the server. Existing job URLs are rebuilt from `BASE_URL` on each response. |
| Copy button says it could not copy | Browsers restrict clipboard access outside secure contexts. The URL field is selectable, so copy it manually. |
| Port 5000 already in use | Set `PORT` in `server/.env` and update `BASE_URL` and `client/.env`'s `VITE_API_URL` to match. |
| Demo script exits with `HTTP 404` | The ping token is wrong or the job was deleted. Copy the current ping URL from the job detail panel. |
| Preview data disappears after restarting | The in-memory demo dataset is temporary. Run the server normally against your MongoDB to keep jobs and pings. |

## Design notes and limitations

- Status is derived, not stored, so there is no worker process to maintain; every API read recomputes it from timestamps.
- Ping history is capped at the 20 newest entries in the job detail response, and deleting a job deletes all of its pings.
- This project has no authentication or user accounts: anyone who can reach the API can manage jobs, and the ping URL token is the only secret. Do not expose it publicly without adding access control.
- There are no outbound notifications (email, Slack, etc.) when a job goes down; failures are surfaced in the dashboard only.
- The dashboard polls every 10 seconds rather than using websockets, which keeps the client simple; status transitions can therefore take up to ~10 seconds to appear.
- Pings have no request body, and an optional message or source IP is not stored.
