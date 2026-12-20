## AI development experience (Code0)

I used the Code0 VS Code extension on this repository to understand the status engine, review a responsive CSS bug fix, add an API boundary test, and trace the create-job request from React through Express to MongoDB. I treated Code0's output as a starting point: I read every affected file, ran the server tests and client build, and checked the UI at desktop and mobile widths before accepting any change.

### 1. Understanding computed status

- **What I asked Code0:** How a job's status is calculated, where `statusService.js` is called, and why status is not stored in MongoDB.
- **How Code0 helped:** It explained that `getNextDeadline` uses `lastPingAt` (or `createdAt` before the first ping) plus `intervalMinutes`, and that `getJobStatus` checks `isPaused` first, then `pending`/`up` before the deadline, then `late` inside the grace window, then `down`. It also showed that `buildJobResponse` adds `status` and `nextDeadline` on every read, so no status is stored.
- **How I verified it:** I traced `getJobStatus` and `getNextDeadline` in `server/src/services/statusService.js` and their use in `server/src/controllers/jobController.js`, then ran `cd server && npm test` (35/35 passing at that time).
- **Outcome:** Confirmed that status is computed on every read from `lastPingAt`/`createdAt`, interval, and grace, so there is no background scheduler or stale status field.

### 2. Reviewing the mobile form layout fix

- **What I asked Code0:** To analyze commit `254d5d6` and explain the blank gap above the Add job button at 390px.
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