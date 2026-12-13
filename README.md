# CS ARCS

The Computer Science Assistance Request and Credit System is a local application for Kuwait University's Computer Science Department. Junior students request help, eligible seniors schedule tutoring in designated library rooms, and assigned faculty review participation and award extra credit.

## Run locally

Use Node.js 22.13 or later and npm.

```sh
npm ci
npm run dev
```

Open the **Local** URL printed by Vite. It starts at **http://localhost:8081** and tries the next port if that one is occupied. Vite serves the frontend and the local Express API on the same port. The development command creates the SQLite database at `backend/database/data/arcs.sqlite`, and seeds a new database with 10 juniors, 8 seniors, 3 faculty members, 8 courses, and 30 requests. Demo data persists across restarts. `npm run seed` also initializes a fresh database. Use a new `DATABASE_PATH` to start a separate demonstration without losing existing data.

Press Ctrl+C to stop the app. To choose a different starting port, use `npm run dev -- --port 8082`.

## Demo accounts

With demo seeding enabled outside production, select a role and enter any valid email address and non-empty password. Unrecognized credentials open the shared account for the selected role. Production verifies account credentials and assigned roles. The seeded accounts below use the password **`ArcsDemo2026!`**.

| Role | University email |
| --- | --- |
| Junior Student | `junior@ku.example` |
| Senior Student | `senior@ku.example` |
| Faculty Member | `faculty@ku.example` |

### Demonstration walkthrough

1. As the junior, submit a Programming 1 request with an exam date within seven days. Verify that it appears with High priority in My Requests.
2. As the senior, find the new request in **Available Requests**. High-priority items appear first, ordered from oldest to newest. Accept it and select a future time and library room. Add a tutoring note or upload a supporting file.
3. As faculty, open the accepted task under **Tasks for Review**. Use the **Development Attendance Simulator** to record both students. In development, verified simulated records let both students confirm immediately, including for a future demo session.
4. As each student, open the request or session and select **Confirm Completion**. Return to faculty, verify the four participation checks, enter feedback, confirm the quality standard, and approve extra credit. The decision appears in **Reviewed Tasks** and in the senior's notifications.
5. Use three browser profiles or sign out between roles. Changes refresh across signed-in profiles within five seconds and immediately when a tab regains focus.

The fixtures include a missing-attendance task, earlier approvals and rejections, and a cancelled senior assignment with a reopened request. A faculty reviewer can try the simulator's single-participant scenarios to see which evidence is missing.

## Rules and configuration

- `ACTIVE_TASK_LIMIT` defaults to **2**, pending department confirmation. Only Accepted requests count against the limit. Both confirmations move a task to faculty review and free the senior's slot.
- Faculty responsibility is assigned per course. Eligibility uses current enrollment and explicit course relationships, including Software Engineering → Programming 1. Demo mappings are fictional and need department confirmation before actual use.
- The demo assumes one-hour sessions and uses Kuwait time for exam priority and scheduling. Overlapping reservations for the same room or participant are blocked. Cancelling an accepted senior session reopens the junior's request and preserves the previous session history.
- Both student confirmations and verified attendance at the assigned room are required before finalizing a review. Approval also requires an eligible course relationship and faculty confirmation of tutoring quality. Extra credit is recorded as a decision with feedback and no numeric value.
- The attendance simulator is restricted to assigned faculty and enabled by the development command. The external library API was unavailable, so the supplied attendance records are identified as **Simulated**. The endpoint is disabled when `NODE_ENV=production`, regardless of other settings.
- The Forgot Password dialog directs users to administrator-assisted recovery. The demo has no university identity provider or mail service.
- `DATABASE_PATH` configures local storage. For the built app started with `npm start`, `API_PORT` and `HOST` configure the standalone Express listener, which defaults to `127.0.0.1:3001`.

## Verification and build

```sh
npm run lint
npm test
npm run build
npm start
```

The integration tests use a temporary SQLite database and a loopback HTTP server. For the built local app, open **http://127.0.0.1:3001**. For deployment with existing managed accounts and an HTTPS reverse proxy, set `NODE_ENV=production`. This enables Secure session cookies and disables attendance simulation. Keep demo seeding disabled in a deployment and use a dedicated database. `SECURE_COOKIE=0` is available for deliberate local HTTP checks of production mode.

The React/TypeScript application lives in `frontend/src`. The Express routes, workflow services, SQLite schema, seed data, and tests live under `backend/`.
