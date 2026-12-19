# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /api/saved`, `POST /api/saved`, and `DELETE /api/saved/:jobId` manage saved jobs, and `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved.js`: reading, atomically writing, and updating saved job IDs.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Saved jobs

### What was built

- **Persistence (`lib/saved.js`)**: stores saved job IDs in `saved.json` (created automatically on first save) using atomic temp-file writes and pure helper functions (`addSavedId`, `removeSavedId`, `resolveSavedJobs`).
- **API (`server.js`)**:
  - `GET /api/saved` returns the saved jobs (full objects resolved from `jobs.json`).
  - `POST /api/saved` with `{ "jobId": "..." }` validates the body, returns `400` for invalid JSON or missing `jobId`, `404` for an unknown job ID, `201` when newly saved, and `200` if already saved (keeping one copy).
  - `DELETE /api/saved/:jobId` removes a saved job (`200`), or returns `404` if it is not saved.
  - Writes are serialized through a promise chain so concurrent requests do not overwrite each other.
  - `createApp({ jobsPath, savedPath })` accepts injected paths so tests stay isolated in a temp directory.
- **UI (`public/index.html`, `public/app.js`)**:
  - Each job row has a **Save** button (turns into a disabled **Saved** button once saved, including across live searches).
  - A **Saved jobs** section on the same page shows the saved count, an empty-state message when none are saved, and a **Remove** button on each saved job.
  - Saved jobs persist across page reloads and server restarts.
  - Failed API requests display the server's error message inline.
- **Tests (`test/saved.test.js`)**: unit tests for the pure helpers and storage round-trip, plus HTTP integration tests covering listing, saving, deduplication, persistence across server restart, removal, unknown IDs, and bad request bodies.

### One decision made and why

`saved.json` stores only an array of `jobId` strings (for example `["j1", "j4"]`) rather than full job objects. Full details are resolved from `jobs.json` on `GET /api/saved`. This keeps the file small, avoids stale titles or stipends if `jobs.json` changes, and makes deduplication trivial.

### What I would do next

- Add per-user saved lists (with simple authentication or sessions) backed by a database such as SQLite or Postgres if multiple students share the server.
- Add filtering/sorting inside the saved jobs list and optional personal notes or application status ("Saved", "Applied", "Interview").
- Add lightweight end-to-end browser tests for the save/remove/reload flows.

### Tool assistance note

An AI coding assistant helped draft the implementation (`lib/saved.js`, updates to `server.js`, `public/index.html`, `public/app.js`, `test/saved.test.js`, and this README section) after planning the design. Review and run `npm test` and manual browser checks before submitting.
