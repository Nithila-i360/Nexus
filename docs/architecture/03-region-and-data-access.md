# Connection, Credentials, and Caching

## No Region Selector

There is no UK/AUS (or any other) region selector, region state, cookie, or region-aware fetch path in the frontend. The app always targets `dtvd_core` as its core database name; `dtvd_employee` and `dtvd_iot` are fixed sibling database names on the same cluster, reached via `useDb()` — see [db.ts](../../src/domain/shared/db.ts). The only choice a user makes is the MongoDB connection URI submitted at `/connect`.

## Connection Model

One Mongoose connection for the whole process, created by `initDatabaseConnection(uri)` and read via `getActiveConnection()`: [connection.ts](../../src/server/database/connection.ts). It does not persist across a process restart. Every logical database is reached from that same connection with `.useDb(name, { useCache: true })` rather than opening separate connections — the old version of this app opened three (core, employee, IoT) independently; this version opens one.

Two more sibling databases joined that list for the configuration panel, on the same terms: `dtvd_config_service` ([config-service.ts](../../src/domain/database/models/config-service.ts)) and `dtvd_third_party_connector` ([third-party-connector.ts](../../src/domain/database/models/third-party-connector.ts)). Checked against igs-qa on 2026-10-18: the URI entered at `/connect` lists and reads both, so neither needs its own connection, URI or environment variable. Their names are overridable with `CONFIG_DATABASE_NAME` / `THIRD_PARTY_CONNECTOR_DATABASE_NAME`, matching the existing `CORE_DATABASE_NAME` convention. The connection state machine is untouched.

`requireActiveDatabaseConnection()` / `redirectIfDatabaseConnected()` in [server/session.ts](../../src/server/session.ts) are the guards pages and layouts use to redirect to/away from `/connect`.

## Credential Handling

The browser submits the URI as form data to a Server Action (`connectDatabase` in [actions/database/connect.ts](../../src/actions/database/connect.ts)); it's consumed server-side and never echoed back to the client. Every module that touches Mongoose is `server-only`. The UI only ever receives mapped, serializable records (`src/types/database.ts` shapes), never Mongoose documents or the URI itself.

This is not user authentication for the dashboard. Anyone who can reach the running app can submit a URI, and all visitors share whichever connection is currently active.

A separate credential path exists for the support-agent features (opening a device tunnel, polling live status): an AWS IAM Identity Center device-authorization sign-in, handled by [server/aws/agent-session.ts](../../src/server/aws/agent-session.ts) and surfaced as the "Sign in" chip in the dashboard header ([session/agent-chip.tsx](../../src/components/dashboard/session/agent-chip.tsx)). This authenticates a _person_ to the tunnel-control Lambda; it has no relationship to the MongoDB connection above and doesn't gate any other part of the dashboard.

## Caching and Invalidation

There is no Redis, no persistent cache, and no cross-request cache of any kind. Every exported domain read function is wrapped in React's `cache()` (e.g. [organisations/queries.ts](../../src/domain/organisations/queries.ts)) — this only deduplicates identical calls made during a single render/request, exactly like `fetch`'s built-in request memoization. It buys nothing across separate requests or page loads.

Live device status has its own short-lived, non-MongoDB cache: [server/tunnels/session-registry.ts](../../src/server/tunnels/session-registry.ts) keeps an in-memory poll cache per open tunnel session, read by [actions/gate-live-status.ts](../../src/actions/gate-live-status.ts) roughly every 5 seconds while a person is signed in and viewing a gate page.

The only MongoDB-connection invalidation is closing it: `closeDatabaseConnection()` clears the singleton and every page redirects to `/connect` on the next `requireActiveDatabaseConnection()` check.

## Operational Consequences

- A process restart clears the MongoDB connection by design; it must be re-entered at `/connect`.
- Multiple dashboard visitors are not isolated from each other — they share one connection and one view of the data.
- The AWS sign-in session and any open tunnels are also process-local state ([session-registry.ts](../../src/server/tunnels/session-registry.ts)) — they don't survive a restart either.
- A multi-tenant or multi-region product needs an explicit backend decision about database routing, identity, and secret storage before adding frontend controls for it.
