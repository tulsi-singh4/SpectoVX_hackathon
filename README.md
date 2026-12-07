# StateSync Web — Hackathon

A cross-device workspace recovery demo. Users edit a dashboard workspace on one device,
and the latest saved state can be restored on another device using the same workspace ID.

## Features
- Automatic state capture with debounced autosave
- Shared backend and SQLite persistence
- Cross-device synchronization through periodic polling
- Offline draft storage in localStorage and automatic retry when online
- Version-based conflict detection and simple latest-update-wins recovery
- Restores title, notes, workflow stage, selected components, active tab and scroll position

## Requirements
- Node.js 18+
- npm

## Run locally

### 1. Start backend
```bash
cd backend
npm install
npm run dev
```
Backend runs at http://localhost:4000

### 2. Start frontend (new terminal)
```bash
cd frontend
npm install
npm run dev
```
Open the Vite URL, usually http://localhost:5173

Open the app in two browser windows/devices and enter the same Workspace ID (for example `team-demo`).
Changes saved in one window will appear in the other.

## Demo flow
1. Open the app in two browser windows.
2. Enter the same Workspace ID in both.
3. On Device A, change the title, notes, workflow stage and selected components.
4. Wait for “Saved to cloud”.
5. On Device B, observe the restored state.
6. Disconnect Device A's internet, make edits, and observe “Saved offline”.
7. Reconnect; the app retries saving the local draft.

## API
- `GET /api/health` — server status
- `GET /api/workspaces/:id` — fetch workspace state
- `PUT /api/workspaces/:id` — save state using `expectedVersion`

## Important scope note
This is a hackathon MVP, not a production identity/security system. The workspace ID acts as a demo sharing key.
For production, add authentication, per-user authorization, encrypted transport (HTTPS), audit logs,
stronger merge rules, schema validation, rate limiting and automated backups.


**Developed with ♥️ by :** [Tulsi Singh](https://github.com/tulsi-singh4)
