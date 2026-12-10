# ACL / User Groups — Dev Notes

Living notes for the ACL/User Groups work: what the data actually looks like,
what has been built, and what is still planned. Update this file as each
change lands.

## 1. What "group" means here

There are three different things in the database that are easy to confuse:

| Concept | Collection | Meaning |
| --- | --- | --- |
| **ACL group definition (sync source)** | `dtvd_core.groups` | The real group: `name`, `kind`, `include`, `organization`, `key`, `description`. Source of truth used by the sync check (~1188 rows in QA). |
| **Employee copy — portal display source** | `dtvd_employee.groups` | The employee service's copy of the same row (`_id` is shared). The portal reads group definitions from here. |
| **Group membership** | `dtvd_employee.usergroups` | Links a worker to a group via `user` → `group`. Each row carries a `kind` (`USER`, `VISITOR`, … depending on the environment); the UI reads the real kinds from the database. |

Other services also hold `groups` copies (`analytics`, `opensearch_v2`, `rdat`,
`fatigue`, `device`, `iot`, `notification`). They share the `_id`, but store
different fields:

- `analytics`, `fatigue`: no `kind` / `include`.
- `rdat`: `organization` is a **string**, not an ObjectId.
- `rdat` (~696) and `fatigue` (~1136) hold subsets of the full ~1188 groups.

The portal reads group definitions from the **employee copy**
(`dtvd_employee.groups`) for display; the sync check still treats
`dtvd_core.groups` as the source of truth and compares the copies against it.

## 2. Current status

| Change | Scope | Status |
| --- | --- | --- |
| 1 | Domain reads (`src/domain/groups.ts`) | Done — on `main` |
| 2 | Routes, pages, group/member tables, sidebar nav | Done — `feat/acl-groups-phase-2-routes` |
| 3 | Worker profile "Groups" card | Done — `feat/acl-groups-phase-3-worker-card` |
| 4 | "Find groups by worker" interactive lookup | Done — `feat/acl-groups-phase-4-find-by-worker` |
| 5 | Group sync validation (core → service copies) | Done — `feat/acl-groups-phase-5-sync` |
| 6 | Unit tests + `lint` / `typecheck` / `build` | Done — `feat/acl-groups-phase-6-tests` |
| 7 | DB-driven member-kind filter + "All kinds" | Done — `feat/acl-groups-member-kinds` |
| 8 | Group display source → `dtvd_employee.groups` | Done — `feat/acl-groups-employee-source` |
| 9 | Worker card + find-by-worker show all kinds | Done — `feat/acl-groups-worker-all-kinds` |
| 10 | Group member counts include all kinds | Done — `feat/acl-groups-member-counts` |

## 3. Change 1 — domain reads

**File:** [`src/domain/groups.ts`](../../src/domain/groups.ts) (server-only, read-only).

| Function | Purpose |
| --- | --- |
| `listGroupsPage(orgId, cursor, query)` | Keyset page of groups, sorted by name. `orgId = 'all'` lists every org; `query` searches the name. Returns `GroupRow`s with org name + member count. |
| `groupOrganisationFacets()` | Every org that owns groups, with its group count (the category filter). |
| `getGroupDetail(orgId, groupId)` | One group scoped to its org; wrong-org ids return `null`. |
| `listGroupMembersPage(groupId, cursor, kind)` | Paged memberships; `kind` is one `usergroups.kind` value, or `null` for every kind. Hydrates worker name/status/employee ID. |
| `groupMemberKindFacets(groupId)` | The `usergroups.kind` values present on one group, with counts — drives the member-kind dropdown from real data. |
| `listGroupsForWorker(workerId)` | Worker → groups: `usergroups` rows for the worker, resolved to the employee group copy. |
| `searchWorkersForGroups(orgId, query)` | Worker lookup: exact id, or name/employee-ID search capped at 10. |

Key rules:

- Uses the shared signed keyset pagination (`keysetPage` from
  [`cursor.ts`](../../src/domain/database/cursor.ts)). The cursor scope includes
  the org and search term, so a token cannot be replayed on another filter.
- Member counts are one `$group` aggregation per page — no N+1 queries.
- Org names are resolved in one `$in` lookup per page.
- `assignedBy` exists on production `usergroups` rows but is not declared in the
  Mongoose schema, so it is not exposed yet.

### Query shapes

```ts
// Group list (employee copy)
Group.find({ organization: orgId /* or {} */ })
     .sort({ name: 1, _id: 1 })          // keyset page

// Category counts (employee copy)
Group.aggregate([{ $group: { _id: '$organization', count: { $sum: 1 } } }])

// Members of one group, optionally filtered to one kind
UserGroup.find({ group: groupId /*, kind */ })
User.find({ _id: { $in: userIds } })

// Kinds present on one group (dropdown options)
UserGroup.aggregate([
  { $match: { group: groupId } },
  { $group: { _id: '$kind', count: { $sum: 1 } } },
])

// Groups for one worker
UserGroup.find({ user: workerId, kind: 'USER' })
Group.find({ _id: { $in: groupIds } })
```

## 4. Change 2 — routes and pages

| Route | File | What it does |
| --- | --- | --- |
| `/dashboard/groups` | [`src/app/dashboard/groups/page.tsx`](../../src/app/dashboard/groups/page.tsx) | All groups, name search, organisation filter, pager |
| `/dashboard/[orgId]/groups` | [`src/app/dashboard/[orgId]/groups/page.tsx`](../../src/app/dashboard/[orgId]/groups/page.tsx) | One organisation's groups |
| `/dashboard/[orgId]/groups/[groupId]` | [`src/app/dashboard/[orgId]/groups/[groupId]/page.tsx`](../../src/app/dashboard/[orgId]/groups/[groupId]/page.tsx) | Group fields + member table (all kinds, DB-driven kind filter) |

Route helpers are centralised in [`src/lib/routes.ts`](../../src/lib/routes.ts):
`routes.groups()`, `routes.orgGroups(orgId)`, `routes.group(orgId, groupId)`.

Components:

- [`group-tables.tsx`](../../src/components/dashboard/group-tables.tsx) —
  `GroupTable`, `GroupMembersTable` (server, presentational).
- [`group-filters.tsx`](../../src/components/dashboard/group-filters.tsx) —
  GET-based search/org filter and membership-kind filter. Plain HTML forms, so
  they work before any client JS loads.
- Sidebar entry "Access Groups" added in
  [`dashboard-sidebar.tsx`](../../src/components/dashboard/dashboard-sidebar.tsx).

Behaviour notes:

- Group rows link to the group detail page; the organisation column links to
  that org's group list.
- Members show every kind by default ("All kinds"); the dropdown lists the
  `usergroups.kind` values actually present on that group (with counts), read
  from the database — nothing is hardcoded.
- 10 rows per page, with prev/next via the shared `Pager`.

## 5. Change 3 — worker profile groups card

The worker detail page shows the worker's group memberships (every
`usergroups.kind`), read from `dtvd_employee.usergroups` and resolved to the
employee group copy.

- Component: [`worker-groups.tsx`](../../src/components/dashboard/worker-groups.tsx)
  — an async server component that calls `listGroupsForWorker(workerId)`.
- Rendered on
  [`workers/[workerId]/page.tsx`](../../src/app/dashboard/[orgId]/workers/[workerId]/page.tsx)
  under a "Groups" heading, above the sync/access-key sections.
- Each row links to the group detail page and shows both the group's own kind
  and the membership kind(s) linking the worker to it; the card shows an empty
  state when the worker has no memberships.

## 6. Change 4 — find groups by worker

The global groups page now has a "Find groups by worker" card:

- Component: [`group-worker-lookup.tsx`](../../src/components/dashboard/group-worker-lookup.tsx)
  — a client island using TanStack Query mutations.
- Server action: [`group-lookup.ts`](../../src/actions/group-lookup.ts)
  (`searchWorkersForGroupLookup`, `fetchWorkerGroupsForLookup`). Both call
  `requireActiveDatabaseConnection()` first, like every other action.
- Search looks up workers by exact id, name or employee ID (case-insensitive,
  capped at 10), optionally scoped to one organisation. Picking a worker loads
  their group memberships (all kinds) as a table linking to group detail.
- `searchWorkersForGroups(orgId, query)` now accepts `orgId = 'all'` to search
  every organisation and returns each worker's organisation name/id.

## 7. Change 5 — group sync validation

Compares the core group definition (`dtvd_core.groups`) with each service's
copy by `_id`, on demand from the group detail page. It mirrors the worker-sync
framework (`domain/worker-sync/`).

Files:

- [`src/domain/database/models/group-copies.ts`](../../src/domain/database/models/group-copies.ts)
  — loose model on collection `groups`, registered once per database.
- [`src/domain/group-sync/compare.ts`](../../src/domain/group-sync/compare.ts)
  — pure field comparison (`compareGroupCopy`, `checkGroupCopies`), no DB
  imports, ready for unit tests.
- [`src/domain/group-sync/copies.ts`](../../src/domain/group-sync/copies.ts)
  — per-copy field config; `rdat`/`fatigue` are intentionally excluded (subsets,
  plus different field sets).
- [`src/domain/group-sync/check.ts`](../../src/domain/group-sync/check.ts)
  — reads the org-scoped core group, then every copy in parallel with
  `Promise.allSettled`.
- [`src/actions/group-sync-check.ts`](../../src/actions/group-sync-check.ts)
  — `'use server'` wrapper guarded by `requireActiveDatabaseConnection()`.
- [`group-sync-card.tsx`](../../src/components/dashboard/group-sync/group-sync-card.tsx)
  — client card on the group detail page: run on demand, overall badges, one
  expandable row per copy.

Copies compared:

| Copy | Database | Fields |
| --- | --- | --- |
| Employee | `dtvd_employee` | name, kind, include, organisation, key, description |
| Analytics | `dtvd_analytics` | name, organisation, key, description (no kind/include) |
| OpenSearch | `dtvd_opensearch_v2` | name, kind, include, organisation, key, description |

Behaviour:

- Values compare as trimmed text; an empty core value is skipped, and an empty
  / missing copy value shows as a mismatch with `—`.
- Result states: `UP_TO_DATE`, `OUT_OF_DATE` (with field/value pairs),
  `MISSING` (copy has no row with that `_id`), `ERROR` (read failed).
- Audit fields (`updatedAt`, `updatedBy`, `_version`, `__v`, `schemaVersion`,
  `meta`, `createdBy`) are never compared; only the copy's `updatedAt` is
  shown.

A second card (decision still open): membership integrity — orphaned
`usergroups` rows, missing user/group targets, or an organisation mismatch
between the group and its membership rows.

## 8. Change 6 — tests and checks

`domain/group-sync/compare.ts` is pure and unit tested directly:

- [`compare.test.ts`](../../src/domain/group-sync/compare.test.ts) (Vitest,
  10 tests) covers matching fields, per-field mismatches, empty core values,
  ObjectId-vs-string organisation, absent optional fields, every copy status
  (`UP_TO_DATE` / `OUT_OF_DATE` / `MISSING` / `ERROR`), `updatedAt` conversion,
  the summary counts, and the per-copy field config/projection.

Run the ACL tests on their own:

```bash
npx vitest run src/domain/group-sync
```

### Pre-existing test-runner mismatch

`npx vitest run` (all files) also picks up three older `node:test` suites
(`src/domain/configuration/resolve.test.ts`,
`src/domain/third-party-connector/map.test.ts`,
`src/server/hikvision/parse.test.ts`). They are written for `node --test`, so
Vitest reports "No test suite found" for them. This predates the ACL work and
is unrelated; the Vitest-style suites (including this change's) pass.

## 8b. Change 7 — DB-driven member-kind filter

Branch `feat/acl-groups-member-kinds`.

- [`groups.ts`](../../src/domain/groups.ts) adds `groupMemberKindFacets(groupId)`:
  a `$group` over `dtvd_employee.usergroups` scoped to the group, returning
  `{ kind, count }` for each real `kind`. `listGroupMembersPage` now takes
  `kind: string | null` and omits the `kind` condition when `null`.
- [`group-filters.tsx`](../../src/components/dashboard/group-filters.tsx)
  renders "All kinds" plus one option per DB value, labelled with the raw kind
  and its count. No kind is hardcoded.
- [`page.tsx`](../../src/app/dashboard/[orgId]/groups/[groupId]/page.tsx) reads
  the kinds and the member page in parallel; the default is all kinds.
- The dropdown and pager reset together when the kind changes (GET form).

## 8c. Change 8 — group display source

Branch `feat/acl-groups-employee-source`.

- [`employee.ts`](../../src/domain/database/models/employee.ts) gains an
  `EmployeeGroupDoc` / `Group` model for `dtvd_employee.groups` (same fields as
  core plus `completedCount`).
- [`groups.ts`](../../src/domain/groups.ts) now reads group definitions from
  `employeeDatabaseModel('Group')` for the list, org facets, detail and
  worker-group lookups. Organisation names still come from
  `dtvd_core.organisations`.
- The sync check is unchanged: `dtvd_core.groups` remains the source of truth
  that the employee/analytics/opensearch copies are compared against.
- Not switched: the organisation overview page (`src/domain/organisations.ts`)
  and the dashboard "groups" count (`src/domain/overview.ts`) still read core.

## 8d. Change 9 — worker-side all kinds

Branch `feat/acl-groups-worker-all-kinds`.

- `listGroupsForWorker(workerId)` no longer filters `kind: 'USER'`. It reads
  every `usergroups` row for the worker, groups them by `group`, and returns the
  raw membership kinds in `WorkerGroupRow.membershipKinds`.
- [`worker-groups.tsx`](../../src/components/dashboard/worker-groups.tsx) and
  the find-by-worker result in
  [`group-worker-lookup.tsx`](../../src/components/dashboard/group-worker-lookup.tsx)
  show the group's own kind plus a badge per membership kind.
- Empty-state and helper text no longer say "staff" only.

## 8e. Change 10 — member counts include all kinds

Branch `feat/acl-groups-member-counts`.

- `memberCounts` no longer filters `kind: 'USER'`: the per-group "Members"
  number in the group list and detail card counts every `usergroups` row.
- The count now matches the default "All kinds" member table.

## 9. Verification

Run after each change:

```bash
npx next typegen      # regenerate typed routes after adding a page
npm run typecheck
npm run lint
npx vitest run        # full suite; see the pre-existing node:test note above
npm run build         # Change 6 / before merging a route change
```

## 10. Open decisions / known limitations

1. **Sync copies:** decided — employee + analytics + opensearch. `rdat`/`fatigue`
   subsets are left out to avoid expected `MISSING` noise.
2. **"Validate group sync" scope:** copy comparison is implemented; a
   membership-integrity card is still open (orphaned `usergroups`, missing
   user/group targets, org mismatch).
3. **Membership kinds:** resolved — the group detail member table shows all
   kinds by default (dropdown built from real `usergroups.kind` values), the
   worker profile card + find-by-worker result show every membership kind, and
   group member counts include every kind.
4. **`assignedBy`:** present in production `usergroups` but not in the Mongoose
   schema, so it is currently not displayed.
5. **Docs drift:** older architecture docs still describe flat routes and the
   legacy data layer. This file describes the current ACL implementation.
6. **Display source follow-ups:** the ACL group pages read
   `dtvd_employee.groups`, but the organisation overview (`organisations.ts`)
   and the dashboard group count (`overview.ts`) still read `dtvd_core.groups`.
   Switch them too if every group count/list should match the ACL pages.

## 11. Branch history

| Branch | Commit | Contents |
| --- | --- | --- |
| `main` | `3699949` | Change 1 — domain reads |
| `feat/acl-groups-phase-2-routes` | `d8d94fb`, `2c66f06` (merged `1c925d8`) | Change 2 — routes/pages/UI + this doc |
| `feat/acl-groups-phase-3-worker-card` | `792ecec` (merged `d82fca0`) | Change 3 — worker profile groups card |
| `feat/acl-groups-phase-4-find-by-worker` | `01e0093` (merged `5bf29f2`) | Change 4 — find groups by worker |
| `feat/acl-groups-phase-5-sync` | `4f6f68b` (merged `b0fe0ea`) | Change 5 — group sync validation |
| `feat/acl-groups-phase-6-tests` | `50c98a4` (merged `0d6adbb`) | Change 6 — unit tests + full checks |
| `feat/acl-groups-member-kinds` | `1874b5f` (merged `08f192d`) | Change 7 — DB-driven member-kind filter + "All kinds" |
| `feat/acl-groups-employee-source` | `7550ef6` (merged `27dde7a`) | Change 8 — group display source → `dtvd_employee.groups` |
| `feat/acl-groups-worker-all-kinds` | `2642289` (merged `4055a7e`) | Change 9 — worker card + find-by-worker show all kinds |
| `feat/acl-groups-member-counts` | `e33efb4` (merged `9ef285d`) | Change 10 — group member counts include all kinds |
