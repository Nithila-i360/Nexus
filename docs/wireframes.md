# Nexus — Low-Fidelity Wireframes — Full Frontend Spec

> Read-only hierarchy browser: `Organisation → Site → Gate → Device` (Pair shown on Gate & Device, not a level). 8 routes, 20 frames, every state.

## Files

| File                          | Frames                                                                   | Import target |
| ----------------------------- | ------------------------------------------------------------------------ | ------------- |
| `.miro-wireframes-batch1.svg` | 01–08 — `/connect` ×4, Shell, `/dashboard` ×3                            | Miro Batch 1  |
| `.miro-wireframes-batch2.svg` | 09–20 — Organisations, Org/Site/Gate/Device, Search, Errors, Sidebar, IA | Miro Batch 2  |

Import both into Miro (Upload → SVG). Each `<g data-frame>` becomes a Miro Frame. Present from Frames panel. Alternative: open directly in browser.

## Frame Index (20 total)

### Batch 1 — chrome + connect + overview (already exists)

- 01 `/connect` Default — idle, `mongodb+srv://…`, Connect button, `Nexus v1.0` badge — `src/app/connect/page.tsx:12`, `components/connection/ConnectForm.tsx:27`
- 02 `/connect` Validation Error — empty + `Connection string is required` (Zod `databaseConnectionSchema`) — red border `fef2f2`
- 03 `/connect` Connection Error — `Unable to connect` Alert destructive + formErrors map
- 04 `/connect` Connecting — `isPending` disabled button `Connecting…`
- 05 Dashboard Shell — shared chrome: header 64px, sidebar 19rem/4.5rem, main `max-w-[1180px]` — `src/app/dashboard/layout.tsx:20`
- 06 `/dashboard` Overview Default — 4 primary counts + Infrastructure Status bars + Relationships — `src/app/dashboard/page.tsx:27`
- 07 `/dashboard` Loading — `loading.tsx:1` Skeleton `h-5 w-48`, `h-9 w-64`, `4× h-28`
- 08 `/dashboard` Error — `error.tsx:3` `Couldn't load dashboard data` + Try again (`reset()`)

### Batch 2 — hierarchy + system states (this PR)

- 09 `/dashboard/organisations` List Default — Table `Organisation | Ticker | Tenant | Updated` + `Load more ↓` via `useLoadMore` → `GET /api/browse/organisations?cursor=&query=` — `src/app/dashboard/_components/BrowseLists.tsx:57`
- 10 `/dashboard/organisations` Empty & Filtered — split: filtered `q=acme` (1 result, no cursor) vs empty `No organisations found.` + pagination states strip (idle/pending/error) — `BrowseLists.tsx:64`, `LoadMoreButton.tsx`
- 11 `/dashboard/organisations/[orgId]` Detail — `PageTitle` + `StatCards` (Sites, Groups, Tenant, Ticker) + `DetailCard` + `MetadataCard` (hidden if `meta.length==0`) + `SiteList` + `GroupList` — `src/app/dashboard/organisations/[orgId]/page.tsx:30`
- 12 `/dashboard/sites/[siteId]` Detail — `PageTitle` status badge + 4 StatCards + `DetailCard` + `FeatureGrid` (10 flags, `All/Enabled/Disabled` filter + search + `Details` modal) + `GateList` — `src/app/dashboard/sites/[siteId]/page.tsx:28`, `FeatureGrid.tsx:44`
- 13 `/dashboard/gates/[gateId]` Detail — `StatCards` (Devices, Pairs, Integration, Parent) + `DetailCard` + `MetadataCard` + `DeviceList` + `PairList` (`ACL = aclCount+systemAclCount`) — `src/app/dashboard/gates/[gateId]/page.tsx:42`
- 14 `/dashboard/devices/[deviceId]` Full — 4 StatCards (Hardware, Access Types, Controller IP, Provisioning) + `DetailCard` + Pair relationship (role `Entry`/`Exit`/`Device`, partner Link, `pair.active`) + Provisioning (Thing + Certificate + ARN) + `MetadataCard` — `src/app/dashboard/devices/[deviceId]/page.tsx:50`
- 15 `/dashboard/devices/[deviceId]` Standby — orphan breadcrumb (`site/gate null → skip`), `Disabled` badge, `DHCP Local` fallback (`accessControllerIp==null`), empty `supportedAccessTypes` → `—`, hidden Pair/Provisioning/Meta sections — covers every null branch
- 16 Search & Browse API States — `Search devices…` results table → `GET /api/browse/devices?query=&cursor=` + empty `No devices found.` + dark API contract panel (all 6 browse resources + `trail`, status codes 200/400/409/500) + note header search is placeholder — `DashboardHeader.tsx:29`, `src/app/api/browse/[resource]/route.ts:21`
- 17 System States — 404 `Record not found` (`not-found.tsx:5`) vs `error.tsx` vs 409 `Database not connected` + loading skeleton + global auth flow diagram (process-wide connection, guards `requireActiveDatabaseConnection` / `redirectIfDatabaseConnected`)
- 18 Sidebar & Shell Responsive — Expanded 19rem (auto-expanded via `HierarchyTrail` + `expandedIds`, chevron rotate 90°) vs Collapsed icon 4.5rem (tooltip) vs Mobile Sheet overlay (`setOpenMobile(false)`) + chrome pattern strip + responsive spec (64px header, `hidden < md` search)
- 19 Information Architecture — sitemap tree + coverage checklist (8 routes → 20 frames) + user journey flow (Connect → Overview → Org → Site → Gate → Device, alt via sidebar/search)
- 20 Build Notes — tech constraints, data contracts (`src/types/database.ts:11`), UX rules (`—` for null, badge semantics, Pair not a level), file map, next steps (wire header search, URL-synced FeatureGrid filter)

## How to use in Miro

From https://miro.com/app/board/uXjVHw2xWRs=/?share_link_id=814789147406:

1. Upload `batch1.svg` then `batch2.svg` (Miro → ••• → Upload). Each `data-type="frame"` becomes a frame titled `data-title`.
2. Frames auto-layout; drag to align rows 1–6 per header annotation.
3. Present via Miro Frames panel (play button) — order is numeric 01→20.
4. Yellow tags = state annotations = dev acceptance criteria. Blue tags = component mapping.

## Code references (source of truth)

- Routes: `src/lib/routes.ts:6` single source — sidebar, breadcrumbs, tables all use `routes.*`
- Data: `src/types/database.ts:11` serializable view models; `src/server/database/dashboard-data.ts` mappers
- Browse API: `src/app/api/browse/schema.ts:5` Zod `browseResourceSchema` + `browseQuerySchema`; handler returns `CursorPage<T>`
- Client islands: `BrowseLists.tsx`, `HierarchySidebar.tsx:78`, `FeatureGrid.tsx:38`, `LoadMoreButton.tsx`, `useLoadMore.ts`
- Guards: `src/server/connection-session.ts` `readDashboardPage` / `requireActiveDatabaseConnection`

## Fidelity

Low-fi: boxes, monochrome, dashed placeholders, labeled states only. Ready to duplicate in Figma for hi-fi (add brand, tokens, motion `animate-page-in` on /connect only).
