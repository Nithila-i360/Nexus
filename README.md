# Nexus - Support Agent Portal

## Basic setup

### Prerequisites

- Node.js 22 and npm
- Network access to the target MongoDB cluster
- A MongoDB URI with read-only access to the `dtvd_core` database
- Redis is optional for npm development; reads fall through to MongoDB when it is absent

Do not commit the MongoDB URI or place it in browser storage. Nexus accepts it through the connection page and keeps it in server process memory.

### Local development

From the repository root, install the locked dependencies and start the development server:

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. The application redirects to `/connect`; enter the read-only MongoDB URI and confirm that the dashboard loads. Nexus always selects `dtvd_core` from the supplied cluster.

To run the production build locally:

```bash
npm run build
npm start
```

### Docker

The Compose configuration references a local `.env` file. Nexus does not require the MongoDB URI in this file, but the file must exist before starting Compose:

```bash
touch .env
docker compose up --build
```

Then open <http://localhost:3000> and connect through `/connect`. Stop the service with:

```bash
docker compose down
```

The container runs the standalone Next.js server as an unprivileged user and exposes port `3000`. Compose also starts an internal, non-persistent Redis 8 cache. Redis has no host port and the application continues operating if it is stopped.

### Connection behavior

The connection is intentionally process-wide. Nexus is therefore a single-instance, single-operator tool: every visitor shares the connection, and restarting the process clears it. Each successful MongoDB connection receives a new cache scope. Changing connection revokes that scope before MongoDB closes, so data from the previous connection cannot be reused.

### Cache behavior

Redis uses cache-aside reads with a fixed 30-second TTL. The server caches serialized dashboard DTOs, never Mongoose objects, MongoDB URIs, or credentials. Redis is fail-open: cache connection, read, write, and invalidation failures are logged and requests continue to MongoDB. MongoDB failures still surface normally.

See [`docs/decisions/redis-cache-rnd.md`](./docs/decisions/redis-cache-rnd.md) for the TTL, key, invalidation, and hosted-deployment decisions.

For local npm development, set `REDIS_URL` if a Redis server is available. Leaving it unset disables the shared cache without disabling the application.

## Route map

| Route                           | Purpose                                         |
| ------------------------------- | ----------------------------------------------- |
| `/connect`                      | Open the process-wide database connection       |
| `/dashboard`                    | Database record counts                          |
| `/dashboard/organisations`      | Organisation list                               |
| `/dashboard/organisations/[id]` | Organisation fields, sites, and groups          |
| `/dashboard/sites/[id]`         | Site fields, feature settings, and gates        |
| `/dashboard/gates/[id]`         | Gate fields, devices, and pairs                 |
| `/dashboard/devices/[id]`       | Device, pair, partner, and provisioning fields  |
| `/dashboard/search?q=...`       | Search devices by name, serial number, or brand |

## Code flow

Normal page reads are deliberately direct:

```text
app/dashboard/**/page.tsx
  → server/database/dashboard-data.ts
  → server/cache/redis-cache.ts
  → Redis hit, or Mongoose on a miss
  → serializable view model
  → server-rendered page
```

Lists render their first 10 records on the server. The small client list and hierarchy-tree components request later 10-record cursor pages from `GET /api/browse/[resource]`. Connect and disconnect are the only Server Actions because they mutate process state.

The important folders are:

```text
src/app/                         Routes, route UI, and browse Route Handler
src/app/dashboard/_components/  Shared dashboard shell and client islands
src/components/ui/               Reused UI primitives
src/server/cache/                Optional scoped Redis cache-aside layer
src/server/database/             Connection, models, mappers, cursors, reads
src/types/database.ts            Serializable database and page contracts
```

## Development checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
docker compose config
```
