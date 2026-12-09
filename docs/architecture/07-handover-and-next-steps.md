# Handover and Next Steps

## Completed This Port

- Replaced the old three-connection MongoDB setup with one shared connection reaching `dtvd_core`/`dtvd_employee`/`dtvd_iot` via `.useDb()`, and replaced the old Redis-backed cache with React `cache()` request-level dedup, across the entire domain layer: [src/domain](../../src/domain).
- Ported the full domain read layer: organisations, sites, gates (incl. connectivity classification and ACL sync), devices, hierarchy, workers, and actions (incl. the Active Sites report).
- Ported every Server Action (`src/actions`), the AWS support-agent sign-in / tunnel-control infrastructure, the Hikvision ISAPI live-status client, and the Active Sites report exporters (PDF/Excel).
- Ported every dashboard page and feature component: organisations/sites/gates/devices/workers detail pages, the actions feed/KPI UI, live-status widgets, and the Active Sites report page.
- **Rewrote the resource hierarchy sidebar from scratch** (not a port) — descending Organisation -> Site -> Gate -> Device tree, 10-per-page infinite loading, active-route highlighting, a static Workers link per organisation, and auto-expand with the active resource's ancestor chain pinned to the top of each level. This fixed a real bug from the previous implementation: the active trail's node for a given kind was being injected into _every_ expanded branch of that kind regardless of which parent it actually belonged to, so opening one organisation's site could leak into an unrelated organisation's site list. It's now scoped by parent id, and only pins to the top when the resource isn't already visible via "Load more" — an already-loaded resource stays at its natural sorted position.
- Restored the missing shadcn/Radix UI primitives, devops config (Dockerfile, compose, CI, `.env.example` — with Redis references removed since Redis no longer exists in this codebase), and the schema/QA/wireframe reference docs.
- Verified live in-browser against a real connected database and real AWS credentials: overview/organisation/site drill-down, the hierarchy sidebar's bug fix (confirmed two unrelated organisations don't leak into each other), and opening a real SSH/ngrok tunnel to a gate controller.

## Immediate Next Steps

1. **Decide on a test strategy.** This port shipped with zero tests by explicit choice. If regression safety becomes a priority, start with the domain read layer (pure mapper/query logic) and the hierarchy sidebar's trail/pin-to-top logic — both are non-trivial and currently unverified except by manual testing.
2. **Verify AWS/Hikvision code paths beyond the one gate tested here.** Live-status polling was confirmed to open a real tunnel successfully; whether the Hikvision device-status poll itself returns data (versus just tunnel connectivity) wasn't independently confirmed against hardware in this session.
3. **Resolve deployment security before expanding access.** The process-wide MongoDB connection and the lack of dashboard authentication are unchanged from before — decide whether this stays a private single-operator tool or needs real auth.
4. **Confirm the Hikvision credential model.** One shared admin login for every device is a known limitation, not a design goal.
5. **Only then consider a persistent cache.** Measure real query load with `cache()`'s per-request dedup in place before reaching for Redis or Next's `"use cache"`/Cache Components.

## Intentional Tradeoffs to Preserve

- **One Mongoose connection, three logical databases via `useDb()`** — deliberate simplification of the old three-connection model; don't reintroduce separate connections without a measured need.
- **React `cache()` over Redis** — request-level dedup only, no persistent cache. Don't silently reintroduce Redis; if a persistent cache is needed, evaluate Next's `"use cache"`/Cache Components explicitly rather than resurrecting the old Redis layer.
- **Direct domain reads, no repository/API layer** — pages and Server Actions call named, resource-oriented read functions directly.
- **Pair is not a hierarchy level** — it's a relationship rendered on gate/device pages, not a tree position.
- **`cn` comes from the `cn` npm package**, not a local helper — don't reintroduce a `clsx`/`tailwind-merge`-based `cn()` in `lib/utils.ts`.
- **The AWS support-agent sign-in is separate from dashboard access** — don't conflate the two when adding future auth.

## Review Checklist

- [ ] Confirm the security/deployment decision for the MongoDB connection model.
- [ ] Confirm the Hikvision credential and device-kind coverage model.
- [ ] Decide on a test strategy and, if adopted, add it to CI.
- [ ] Validate schema/mapper coverage against representative production data.
- [ ] Record any approved architectural changes in a decisions log.
