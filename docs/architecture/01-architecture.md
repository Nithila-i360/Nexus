# Current Architecture

## System Shape

This is a single Next.js application — no separate REST/GraphQL backend for the dashboard itself. Server Components and Server Actions call domain read functions directly; Client Components call those same domain functions through thin Server Actions, using `@tanstack/react-query` for pagination/polling. A parallel path handles live device connectivity: Server Actions call into AWS/tunnel/Hikvision server modules that don't touch MongoDB at all.

```mermaid
flowchart TD
  Browser[Browser] --> Pages[Server Components / pages]
  Browser --> ClientIslands["Client islands (hierarchy, browse lists, actions UI)"]
  ClientIslands -->|"@tanstack/react-query"| ServerActions["Server Actions (src/actions)"]
  Pages --> Domain[Domain queries, src/domain]
  ServerActions --> Domain
  Domain -->|cache| Domain
  Domain --> Db["src/domain/shared/db.ts"]
  Db -->|"useDb('dtvd_core')"| Core[(dtvd_core)]
  Db -->|"useDb('dtvd_employee')"| Employee[(dtvd_employee)]
  Db -->|"useDb('dtvd_iot')"| Iot[(dtvd_iot)]
  Core --- Conn[One Mongoose connection]
  Employee --- Conn
  Iot --- Conn
  ConnectAction["Connect / disconnect Server Actions"] --> Conn
  ServerActions -->|"gate-live-status, tunnel-control, agent-session"| AwsTunnel["src/server/aws + src/server/tunnels"]
  AwsTunnel --> Hikvision["src/server/hikvision (ISAPI client, over an open tunnel)"]
```

References: [src/domain/shared/db.ts](../../src/domain/shared/db.ts), [src/server/database/connection.ts](../../src/server/database/connection.ts), [src/actions/hierarchy.ts](../../src/actions/hierarchy.ts), [src/actions/gate-live-status.ts](../../src/actions/gate-live-status.ts).

## Request and Data Boundaries

- [src/app](../../src/app) owns routes, page composition, and loading/error/not-found UI. Most route pages are Server Components that call domain queries directly.
- Client islands are marked `'use client'`: [hierarchy.tsx](../../src/components/dashboard/hierarchy.tsx), [browse-lists.tsx](../../src/components/dashboard/browse-lists.tsx), [use-load-more.ts](../../src/components/dashboard/use-load-more.ts), the `actions/`/`live-status/`/`session/` component groups, and [connect-form.tsx](../../src/components/connection/connect-form.tsx).
- [src/actions](../../src/actions) holds every Server Action (`'use server'`): connect/disconnect, browse, hierarchy, actions-feed, device-sync, gate-live-status, worker-sync-detail, tunnel-control, agent-session, reports. These are thin — they call `requireActiveDatabaseConnection()` (or delegate to a domain/server function that does) and then a domain or AWS/tunnel function; they don't contain query logic themselves.
- [src/domain](../../src/domain) is server-only. It owns the shared Mongoose connection access (`shared/db.ts`), schemas/models (`shared/models.ts`), reads, cursor encoding, raw-document mapping, and one subdirectory per resource (`organisations`, `sites`, `gates`, `devices`, `hierarchy`, `workers`, `actions`). Every exported read function is wrapped in React's `cache()`.
- [src/server](../../src/server) holds everything that isn't a MongoDB read: the connection singleton (`database/connection.ts`), the dashboard-connection session guard (`session.ts`), AWS SSO/tunnel-Lambda clients (`aws/`), the in-memory tunnel session registry (`tunnels/`), the Hikvision ISAPI client (`hikvision/`), and report persistence/export (`reports/`).
- [src/lib](../../src/lib) contains route helpers (`routes.ts`) and small format helpers (`utils.ts` — `formatMinutesOfDay`, `formatDate`, `formatDateTime`, `shortId`). Class-name merging is the `cn` npm package directly, not a local helper.
- [src/types](../../src/types) defines serializable browser-facing contracts (`database.ts`, `actions.ts`, `live-status.ts`); Mongoose documents are never passed to clients.
- [src/components](../../src/components) holds reusable UI primitives (`ui/`), the connection form (`connection/`), the query provider (`providers/`), small composites (`composite/`), and every dashboard feature component (`dashboard/`, including the `actions/`, `live-status/`, and `session/` subtrees).

First page loads are bounded server reads. Lists use a page size of 10 (`PAGE_SIZE` / `TREE_PAGE_SIZE` in `shared/db.ts`); later pages use opaque cursors fetched through Server Actions.

## Folder Responsibilities

- `src/app`: routes, layouts, and route-level loading/error/not-found UI.
- `src/domain`: server-only reads — connection access, schemas, mappers, cursor/query helpers, and one module per resource.
- `src/actions`: every Server Action; thin wrappers around domain/server calls.
- `src/server/database`: the single Mongoose connection singleton and the dashboard-connection session guard's dependency.
- `src/server/aws`, `src/server/tunnels`, `src/server/hikvision`: support-agent sign-in, SSH/ngrok tunnel lifecycle, and live device polling — independent of the MongoDB connection.
- `src/server/reports`: Active Sites report persistence and PDF/Excel export.
- `src/components/ui`: shadcn/Radix primitives.
- `src/components/dashboard`: every dashboard feature component, organized by feature (`actions/`, `live-status/`, `session/`) or as flat files for page-level composites.
- `src/components/connection`, `src/components/composite`, `src/components/providers`: the connect form, small reusable widgets (logo, copy button), and the React Query provider.
- `src/hooks`: mobile breakpoint hook.
- `src/lib`: routes and format helpers.
- `src/types`: serializable database/action/live-status contracts.
- `scripts`: optional seed script; not a runtime mock provider.
