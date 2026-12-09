# Development Setup and Workflow

## Clean Clone

1. Install Node. The Docker image uses Node 22; CI uses Node 24 — either works locally: [Dockerfile](../../Dockerfile), [.github/workflows/ci.yml](../../.github/workflows/ci.yml).
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env` if you need the seed script, AWS support-agent sign-in, tunnel control, or Hikvision live status. None of these are required just to browse a connected database: [.env.example](../../.env.example).
4. Start development with `npm run dev` and open `http://localhost:3000`.
5. Enter a URI with `mongodb://` or `mongodb+srv://` at `/connect`. The server always targets `dtvd_core` as the core database (`dtvd_employee`/`dtvd_iot` are reached from the same connection) and expects an `organizations` collection to exist: [connection.ts](../../src/server/database/connection.ts), [db.ts](../../src/domain/shared/db.ts).

Optional seed workflow: set `MONGODB_URI` in your environment, then run `node scripts/seed-core-databases.mjs`. It writes generated organisation/site/gate/device/pair records into both `useu_core` and `dtvd_core` and is not required against an existing database: [scripts/seed-core-databases.mjs](../../scripts/seed-core-databases.mjs).

Docker workflow: `docker compose up --build` runs the standalone app on port 3000 and reads `.env`: [compose.yaml](../../compose.yaml), [Dockerfile](../../Dockerfile). There's no Redis (or any other) container to bring up alongside it.

## Checks

Run locally before handover or merge:

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run build`

There is no `npm test` — this repo has no test runner. The CI workflow runs typecheck, lint, and build for PRs targeting `main`/`dev`: [.github/workflows/ci.yml](../../.github/workflows/ci.yml).

## Branches and Hooks

No branch-naming convention is enforced in repository configuration.

The pre-commit hook runs `npx lint-staged`: [.husky/pre-commit](../../.husky/pre-commit). `lint-staged` runs ESLint `--fix` and Prettier on `*.{js,mjs,ts,tsx}`, and Prettier on `*.{json,md}`: [package.json](../../package.json). The `prepare` script installs Husky.

## First-Hour Gotchas

- The core database name is fixed to `dtvd_core`; the connection URI's own path/database segment doesn't override it.
- The MongoDB connection is process-wide: a second visitor shares whoever connected first, and disconnecting affects everyone in that process.
- A missing `organizations` collection is reported as an invalid database even if the host is reachable.
- The dashboard connect form is not authentication — treat it as a shared operator tool, not a login.
- The support-agent "Sign in" chip is a _separate_ AWS identity, only needed for tunnel/live-status features; it does nothing for the rest of the dashboard.
- Opening a device tunnel takes a few seconds to establish before live status flips from "stub" to real data — that's tunnel/Lambda latency, not a bug to chase.
- Later list pages and hierarchy branches are fetched through Server Actions with opaque cursors — malformed ids or cursors are rejected server-side.
- There is no test suite; rely on `typecheck`/`lint`/`build` plus manual verification.
