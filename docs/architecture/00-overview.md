# Nexus Dashboard Overview

## Purpose

Nexus (package name `nexus`) is an internal operator dashboard for the `dtvd_core` / `dtvd_employee` / `dtvd_iot` MongoDB estate: **Organisation -> Site -> Gate -> Device**, related Pair/worker/action records, and live device connectivity through a support-agent AWS tunnel. It's the Next.js App Router UI in [src/app](../../src/app), backed by the domain read layer in [src/domain](../../src/domain), server actions in [src/actions](../../src/actions), and AWS/tunnel/Hikvision integrations in [src/server](../../src/server).

This is a from-scratch rewrite of an earlier version of the same product, built on top of the old repository's git history so prior commits are preserved. It intentionally changes two things from the old version: one shared Mongoose connection instead of three, and React's `cache()` for request-level read memoization instead of Redis.

## Stack

- Next.js `16.3.5`, React and React DOM `19.2.8`: [package.json](../../package.json)
- TypeScript `^5`, ESLint `^9` (with `@tanstack/eslint-plugin-query`): [package.json](../../package.json)
- Mongoose `^9.10.1` for MongoDB access: [package.json](../../package.json)
- `@tanstack/react-query` `^5.103.2` for client-side data fetching, pagination, and polling
- Tailwind CSS `^4`, `tw-animate-css`, `shadcn`, Radix UI (`radix-ui`), and `lucide-react`: [package.json](../../package.json)
- `@aws-sdk/client-sso`, `@aws-sdk/client-sso-oidc`, `@aws-sdk/client-sts`, `aws4fetch` for the support-agent sign-in and tunnel-control Lambda calls
- `fast-xml-parser`, `undici` for the Hikvision ISAPI client
- `pdfkit`, `write-excel-file` for the Active Sites report exporters
- No test runner. Vitest was in the old repo; this port deliberately excludes it (see [06](./06-dev-setup-and-workflow.md) and [07](./07-handover-and-next-steps.md))
- Node 22 in the production Docker image: [Dockerfile](../../Dockerfile). CI uses Node 24: [.github/workflows/ci.yml](../../.github/workflows/ci.yml)

## Current Status

### Works end to end

- Entering a MongoDB URI at `/connect` and connecting: [src/components/connection/connect-form.tsx](../../src/components/connection/connect-form.tsx), [src/actions/database/connect.ts](../../src/actions/database/connect.ts), [src/server/database/connection.ts](../../src/server/database/connection.ts)
- Server-rendered overview counts, and full drill-down pages for organisations, sites, gates, devices, workers, and worker profiles: [src/app/dashboard](../../src/app/dashboard)
- A rewritten resource-hierarchy sidebar: descending Organisation -> Site -> Gate -> Device tree, 10-per-page infinite loading, active-route highlighting, and auto-expand with the active resource's ancestor chain pinned to the top of each level (only when not already paged in): [src/components/dashboard/hierarchy.tsx](../../src/components/dashboard/hierarchy.tsx)
- Action feeds and KPI totals at the site, organisation, worker, and device level, plus a global "today" summary on the overview page: [src/domain/actions/queries.ts](../../src/domain/actions/queries.ts), [src/components/dashboard/actions](../../src/components/dashboard/actions)
- The Active Sites report: generation, listing, PDF/Excel export, and persistence: [src/actions/reports.ts](../../src/actions/reports.ts), [src/server/reports](../../src/server/reports)
- Support-agent AWS sign-in, opening/closing an SSH tunnel to a gate's IoT controller, and polling live device connectivity over that tunnel through the Hikvision ISAPI client — verified against a real device in this environment: [src/server/aws](../../src/server/aws), [src/server/tunnels](../../src/server/tunnels), [src/server/hikvision](../../src/server/hikvision), [src/components/dashboard/live-status](../../src/components/dashboard/live-status)
- Disconnecting the shared connection: [src/actions/database/disconnect.ts](../../src/actions/database/disconnect.ts)

### Stubbed, absent, or deliberately limited

- There is no login, user identity, authorization, or tenancy isolation for the dashboard itself. The supplied URI creates one process-wide connection shared by every visitor: [src/server/database/connection.ts](../../src/server/database/connection.ts). (The AWS sign-in flow authenticates a person as a _support agent_ for tunnel/live-status Lambda calls specifically — it is not dashboard login.)
- No Redis or other persistent cache. Domain reads are memoized per-request via React `cache()` only: [src/domain/organisations/queries.ts](../../src/domain/organisations/queries.ts).
- No region selector or region state; the app always targets `dtvd_core` as the core database.
- No automated test suite of any kind (unit or end-to-end) — an explicit decision for this port, not an oversight.
- `scripts/seed-core-databases.mjs` can generate seed data but is an optional writing script, not an app fallback or mock data source.
