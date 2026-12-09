# 08 — Request-scoped data layer (retiring `src/domain/shared`)

Status: pages migrated, 2026-09-25. The actions feed and the sync, live-status
and tunnel actions are deferred (`docs/ai/backlog.md`).

## Goal

- In a server-component render, each MongoDB query runs at most once, however
  many components need its result.
- Components fetch what they render. Pages pass **route param strings** down,
  not pre-joined data objects.
- The URL carries the hierarchy: `/dashboard/[orgId]/[siteId]/[gateId]`.
  Breadcrumbs come from params, with no lookups to discover ancestors.
- One pattern the whole app migrates onto. Then `src/domain/shared/*` and the
  mapped types in `src/types/database.ts` are deleted.

Not used: Redis `cachedRead`, Cache Components / `'use cache'`, and nothing
from the legacy query helpers (no generic helpers, no cursor pagination).

## What the platform gives us (verified)

- **`React.cache` is per request.** Components in one render that call the
  same cached function with the same args share one result (Next 16
  `06-fetching-data.md`, "Reusing data with React.cache").
- **Keys:** primitive args are compared by value; objects and arrays by
  identity (React source, `react.react-server.*` `exports.cache`). So cached
  functions take **only string args**, never arrays, objects or `params`.
- **Outside a render there is no dispatcher and `cache` just calls through**,
  e.g. in server actions. Only server components get dedupe. Actions call the
  same functions, and it's harmless.
- **Errors are cached for the request too.** A failed query fails every
  consumer the same way, which lands on `error.tsx`.
- **Layouts don't re-render on navigation, and layouts and pages render
  independently** (`layout.md` "Pathname", `authentication.md` "Layouts and
  auth checks"). So:
  - a layout can't own the breadcrumb, because it would go stale;
  - a layout can't be the only place that checks the URL chain. Each page
    checks its own chain.
- **Layout `params`** cover the root down to that layout. A page gets all of
  them.

## Design

### 1. One rule for query functions

> A cached function's arguments are exactly the route params that scope it,
> as strings, in URL order. Every caller passes the same strings, so every
> call hits the same cache entry.

Each function returns whole lean docs, never a projection (two projections of
one doc are two queries). The filter includes the parent id, so a URL whose ids
don't belong together returns `null`, and the page returns `notFound()`.

```ts
// src/domain/organisations.ts
export const getOrganisation = cache((orgId: string) =>
  isObjectId(orgId)
    ? coreDatabaseModel('Organisation').findOne({ _id: orgId }).lean().exec()
    : null,
);

// src/domain/sites.ts
export const getSite = cache((orgId: string, siteId: string) =>
  isObjectId(orgId) && isObjectId(siteId)
    ? coreDatabaseModel('Site').findOne({ _id: siteId, organization: orgId }).lean().exec()
    : null,
);
export const listSites = cache((orgId: string) => /* find({ organization: orgId }) */);

// src/domain/gates.ts
export const getGate = cache((siteId: string, gateId: string) => /* findOne({ _id: gateId, site: siteId }) */);
export const listGates = cache((siteId: string) => /* find({ site: siteId }) */);

// src/domain/pairs.ts, src/domain/devices.ts — unchanged shape, already follow the rule
listPairsByGate(gateId)       // pairs.find({ gate })
getAllDevicesForGate(gateId)  // derives ids from pairs, one $in; keyed by gateId, not by the id array
```

The chain is checked by the queries themselves. `getSite(org, site)` ensures
the site is in the org, and `getGate(site, gate)` ensures the gate is in the
site. A gate page therefore validates its whole URL with the queries it needs
for breadcrumbs anyway.

Child collections are keyed by the **parent id** (e.g. `getAllDevicesForGate(gateId)`),
never by a list of ids, so they stay cacheable.

Lists return everything unless QA sizes say otherwise. Measured 2026-09-25:
32 orgs, at most 70 gates per site, but up to 509 sites, 1147 groups and 7691
workers per org. Those last three page with **signed keyset cursors**
(`src/domain/database/cursor.ts`):

- **Keyset, never `skip`.** Sort on `(field, _id)` and fetch `limit + 1`.
  Next and previous both work.
- **Signed tokens.** Each token carries an HMAC over a scope string (list +
  parent + filters), using a per-process key. A tampered, foreign or
  malformed token falls back to page 1, so user input never reaches a query
  operator.
- **Where the cursor lives.** It rides in a search param (`?sites=`,
  `?groups=`, `?cursor=` for workers). `Pager` renders the Prev/Next links
  and keeps the other params.
- **Cache keys stay primitive.** The cached getter takes the cursor string
  like any other param.
- **Indexes.** QA has only `_id` indexes on these collections, so each page
  scans the collection. That's fine at today's sizes; suggested indexes are
  in the backlog.

### 2. Routes

```
app/dashboard/
  page.tsx                                   overview
  organisations/page.tsx                     org list        (static beats [orgId])
  reports/active-sites/page.tsx
  [orgId]/page.tsx                           org
  [orgId]/workers/page.tsx                   (static beats [siteId])
  [orgId]/workers/[workerId]/page.tsx
  [orgId]/[siteId]/page.tsx                  site
  [orgId]/[siteId]/[gateId]/page.tsx         gate            ← pilot
  [orgId]/[siteId]/[gateId]/[deviceId]/page.tsx   device seen from its gate
  [orgId]/devices/[deviceId]/page.tsx        device without a gate (333 are unpaired in QA)
```

`routes.ts` helpers take the full chain: `routes.gate(orgId, siteId, gateId)`.
Every current caller already has the parents: tree path, site gate list, action
rows (`org/site/gate` ids) and tunnel identity. Old `/dashboard/gates/[id]`
and similar routes are deleted when their page moves. No redirects, since this
is a single-operator tool; add a redirect only if bookmarks turn out to matter.

### 3. Breadcrumbs

Breadcrumbs are owned by the dashboard layout, through **one catch-all
slot**: `app/dashboard/@breadcrumb/[...segments]/page.tsx`, plus
`@breadcrumb/page.tsx` for `/dashboard` itself and a `default.tsx`, both
returning `null`. An optional catch-all (`[[...segments]]`) is rejected by Next
because it has the same specificity as `dashboard/page.tsx`.
`dashboard/layout.tsx` renders `{breadcrumb}` above `{children}`, and pages
never render breadcrumbs.

- **Why a catch-all.** A slot that doesn't match the URL keeps its previous
  content on soft navigation (`parallel-routes.md` "Soft Navigation"). A
  mirrored slot tree would therefore show stale crumbs on any route someone
  forgot to mirror. The catch-all plus the root `page.tsx` match every
  dashboard URL, so the slot always re-renders.
- **Why not the layout itself.** A layout's `params` stop at its own segment
  (`layout.md`), so `dashboard/layout.tsx` can't see `siteId`/`gateId`, and a
  layout doesn't re-render on navigation. `useParams()` in a client component
  would need a server action to resolve names, with no shared `cache()`.
- **Parsing.** Slot matching is independent of `children`, so the slot
  receives raw `segments: string[]`. It reads them positionally
  (`[orgId, siteId, gateId, …]`), treats `organisations`, `reports` and
  `workers` as literals, and ignores anything that fails `isObjectId`.
- **Cost.** It calls the same cached getters as the page in the same render,
  so **breadcrumbs add zero queries**.
- **Placement.** It sits outside the page's `error.tsx`, so it survives a page
  error.
- **Transition.** Until a route migrates, the slot returns `null` for it and
  that page keeps rendering its own `DashboardBreadcrumb`.
- **Fallback.** If the pilot shows the slot does not dedupe with the page, or
  does not update on soft navigation, each page renders
  `<Breadcrumbs orgId siteId gateId />` itself instead. The same component is
  used either way.

### 4. Pages

A page awaits `params`, runs its chain check in parallel, and renders child
server components with id strings. Each child fetches its own data inside its
own `<Suspense>`:

```tsx
const { orgId, siteId, gateId } = await params;
const [org, site, gate] = await Promise.all([
  getOrganisation(orgId), getSite(orgId, siteId), getGate(siteId, gateId),
]);
if (!org || !site || !gate) notFound();
return <>
  <Suspense fallback={…}><GatePairGrid gateId={gateId} /></Suspense>
  …
</>;
```

The page awaits the chain because it has to call `notFound()` before
streaming. Everything else streams.

### 5. Types

UI uses the `*Doc` types from `database/models/*` directly, plus a tiny
per-entity normalizer only where the raw shape is awkward (`normalizePair`).
`MetaEntry {k,v}` becomes `{key,value}`. Its only consumer is `MetadataCard`;
the old `mapMeta` is changed to emit `{key,value}` so un-migrated pages keep
working.

### 6. Reference-shape risk

The old `referenceFilter` matched refs stored as ObjectId, string, `{_id}` and
`{id}`. New queries match ObjectId only. `pairs` was confirmed in QA. **Each
collection's parent ref is checked against QA data before its phase ships**,
and the result is noted in its schema comment.

## Verification

- `NEXUS_DEBUG_QUERIES=1` → `mongoose.set('debug', …)` logs every command in dev.
  Count per page load, before and after.
  - **Gate pilot target:** organizations 1, sites 1, gates 1, pairs 1,
    devices 1.
  - The sidebar's own org list stays until it migrates.
- A navigation between two gates of one site re-renders only the page segment.
  Expect the same 5, and no layout queries.
- Bad chains 404: a gate id under the wrong site, a site id under the wrong
  org, or a malformed id.
- `npm run typecheck`, `npm run lint`, and a manual click-through.

## Rollout

Done, one conventional commit per step, from `31c528f` (pilot) to `140964e`:

- **Pilot:** the gate page.
- **Foundations:** the cursor module and the org, site, gate, device and
  worker getters.
- **Pages:** the nested org, site, worker and device pages, the sidebar
  tree, and breadcrumbs for every route.
- **Overview and reports:** moved onto the new getters.
- **Cleanup:** deleted the legacy page queries.

`grep -rn "domain/shared" src` now lists only:

- `src/domain/actions/**`, the actions feed and reports (deferred);
- the legacy `gates/queries.ts#getGate`, `devices/queries.ts#getDevice`,
  `workers/queries.ts#getWorker`/`getLatestSyncKeys` and `gates/sync.ts`,
  kept for the sync, live-status and tunnel actions (deferred).

The remaining work is in `docs/ai/backlog.md`.

**Devices** live under the gate they're paired at, validated through that
gate's pairs. That also fixes the old page, which picked an arbitrary pair
for a device in several. Devices reached without a gate use the org-level
route, and tunnel sessions store their page href for the open-tunnels menu.

## Pilot tasks (phase 0)

1. `database/ids.ts`: `isObjectId`.
2. `organisations.ts#getOrganisation`, `sites.ts#getSite`;
   `gates.ts#getGate(siteId, gateId)` replaces `getGateById`.
3. `components/dashboard/breadcrumbs.tsx`: async `<Breadcrumbs>` over `DashboardBreadcrumb`;
   `app/dashboard/@breadcrumb/[...segments]/page.tsx` parses segments into its props (+ root `page.tsx`, `default.tsx`);
   `dashboard/layout.tsx` renders `{breadcrumb}`.
4. Move `app/dashboard/gates/[gateId]` → `app/dashboard/[orgId]/[siteId]/[gateId]`;
   page as in §4; `MetadataCard` `{key,value}` + `mapMeta`.
5. `routes.gate(orgId, siteId, gateId)`; update callers (browse-lists,
   hierarchy, actions table, tunnel-control, device page, device-connectivity-status).
6. `NEXUS_DEBUG_QUERIES` logging; record the gate page count; test bad chains → 404.
