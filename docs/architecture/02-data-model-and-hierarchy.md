# Data Model and Hierarchy

## Hierarchy

The hierarchy terms in code are **Organisation, Site, Gate, and Device** — `HierarchyKind = 'organisation' | 'site' | 'gate' | 'device'`: [src/types/database.ts](../../src/types/database.ts). The discriminant is British-spelled (`organisation`); the Mongoose model is `Organisation` but reads the US-spelled `organizations` collection: [src/domain/shared/models.ts](../../src/domain/shared/models.ts).

```text
Organisation -> Site -> Gate -> Device
```

`Pair`, `Group`, `Tag`, `Thing`, and `Certificate` are not hierarchy levels. `Worker`/`Assignment`/`Action`/`UserState`/`UserGroup` live in a separate logical database (`dtvd_employee`) and relate to the hierarchy by id, not by tree position.

## Three Logical Databases, One Connection

All three are reached through the same Mongoose connection via `.useDb(name, { useCache: true })` — see [db.ts](../../src/domain/shared/db.ts):

- **`dtvd_core`** (`model()`): Organisation, Site, Gate, Device, Pair, Group, Tag, Thing, Certificate.
- **`dtvd_employee`** (`employeeModel()`): User, Employer, Assignment, Site (a separate, employee-DB-local copy of site names), JobRole, Action (the authoritative check-in/check-out log), UserState, UserGroup.
- **`dtvd_iot`** (`iotModel()`): DeviceEvent — raw hardware events, read from the SAME collection name (`actions`) as `dtvd_employee`'s `Action` but a different database and shape; the two share `_id` values one-to-one, which is how a check-in row's real device gets resolved.

## Core Schema Fields

Every core/employee schema also receives `createdAt`/`updatedAt` from `timestamps: true`; the core schemas' shared audit fields are `createdBy`, `updatedBy`, `schemaVersion`, `_version`, `meta`: [models.ts](../../src/domain/shared/models.ts).

- **Organisation / `organizations`**: `name`, `ticker`, `tenant`, `branding`, `description`, plus audit fields.
- **Site / `sites`**: `name`, `alternateName`, `description`, `organization`, `tags`, `status`, `timezone`, `visitorEnable`, `irongateIntegration`, `signinAppIntegration`, `consolidate_check_in`, `automaticQrGenerate`, `checkisSignInBlocked`, `triggerEvacFromVanguard`, `triggerEvacFromIrongate`, `hammertech_legibleKey_customfield`, `automaticEmergencyShutOffOverride`, `automaticEmergencyShutOffTime`, `location`, plus audit fields.
- **Gate / `gates`**: `name`, `description`, `organization`, `site`, `status`, `integration`, `parentStatus`, plus audit fields.
- **Device / `devices`**: `name`, `kind`, `brand`, `serialNo`, `organization`, `paired`, `status`, `supportedAccessTypes`, `accessControllerIp`, `doorProfile`, `thingName`, plus audit fields. `kind` values include `FACE_REC` and `ACCESS_CONTOLLER` (sic — see Naming Mismatches) — these two are the only kinds the Hikvision live-status poller supports (`ISAPI_POLLABLE_KINDS` in [gates/connectivity.ts](../../src/domain/gates/connectivity.ts)).
- **Pair / `pairs`**: `organization`, `site`, `gate`, `entry`, `exit`, `device`, `entryLabel`, `exitLabel`, `ACL`, `active`, `parentStatus`, `skipSync`, `doorProfile`, `legacy`, `systemACL`, `ovpnRef`, `rmsRef`, `rpiClientId`, plus audit fields.
- **Group / `groups`**: `name`, `kind`, `include`, `organization`, `key`, `description`, plus audit fields.
- **Tag / `tags`**: `label`, `type`, `parent`.
- **Thing / `things`**: `name`, `batchCode`, `serialNo`, `status`, `attributes`, plus audit fields.
- **Certificate / `certificates`**: `name`, `status`, `thing`, `certificateArn`, `certificateZipKey`, `deviceCertificateUrl`, `privateKeyUrl`, plus audit fields.

## Employee Database Fields

- **User / `users`**: `fullName`, `profilePhoto`, `employeeID`, `organization`, `status`, `originator` (sync source, e.g. "IGS"), `type` (record type, e.g. "USER"), `contact`, `parentStatus`, `roles`.
- **Employer / `employers`**: `name`, `description`, `status`.
- **Assignment / `assignments`**: `role`, `user`, `site`, `employer`, `organization`, `jobRole`, `kind` (e.g. `USER_SITE_EMPLOYER`), `status`, `parentStatus`. A worker can have several assignment rows ("projects").
- **Site / `sites`** (employee-DB-local): `name`, `alternateName`, `organization`, `status`, `timezone` — resolves `assignments.site`, separate from core's own `sites`.
- **JobRole / `jobroles`**: `key`, `name`, `organization` — resolves `assignments.jobRole`.
- **Action / `actions`**: `organization`, `site`, `gate`, `device` (actually a `pairs` id, not a real device id), `user`, `kind`, `userType`, `employer`, `jobRole`, `assignment`, `time`.
- **UserState / `userstates`**: `organization`, `user`, `action`, `parent`, `top`, `userObj` (embedded snapshot).
- **UserGroup / `usergroups`**: `kind` (mostly `VISITOR`; only `USER` rows are real staff group membership), `user`, `group`, `organization`, `fullName`.

The client-facing types (`Organisation`, `Site`, `Gate`, `Device`, `Pair`, `Group`, `Worker`, `WorkerAssignment`, `WorkerUserState`, etc. in [types/database.ts](../../src/types/database.ts)) expose a narrower, normalized view — see [mappers.ts](../../src/domain/shared/mappers.ts). For example `Device.paired` becomes `pairedCount`, `Pair.ACL`/`systemACL` become `aclCount`/`systemAclCount`, and a worker's `employer`/`jobTitle` are filled in by the caller from a batched lookup rather than being embedded fields.

## Worker Source (IGT vs HammerTech)

Visitors are out of scope in Nexus: workers are `users` with `type: "USER"`, visitors have `type: "VISITOR"`. Filter on `type`, not `createdBy` — some visitors were created by an account UUID too. `WORKER_TYPE` in [workers.ts](../../src/domain/workers.ts) is the shared rule: the worker detail page treats a VISITOR id as `notFound()`. The org worker list has a Type filter (`?type=all|workers|visitors`, default all; anything that isn't `USER` counts as a visitor) and shows visitor names as plain text with a Visitor badge, since they have no profile page. The org page's Worker Summary switches between "With visitors" and "Workers only". The employer filter's counts, the site page's worker list, the activity tables and gate-sync don't distinguish visitors.

`users.createdBy` tells where a worker came from — `workerSource()` in [worker-source.ts](../../src/domain/worker-source.ts), shown as a badge on the worker detail page:

| `createdBy`   | Source                                                                  |
| ------------- | ----------------------------------------------------------------------- |
| `"SYNC_HT"`   | HammerTech sync — has a TPC record                                      |
| a UUID        | IGT, added on the website by that `dtvd_auth.accounts` id               |
| `"sysUser"`   | IGT (system) — only a few old seed users; meaning still to be confirmed |
| anything else | IGT (other), raw value kept                                             |

HammerTech workers link to **`dtvd_third_party_connector.workers`** (TPC, [third-party-connector.ts](../../src/domain/database/models/third-party-connector.ts)) by `ig_id`, which is the user's `_id` as a **string** — match it with `user._id.toString()`, not the ObjectId. TPC's own `createdBy` (`"sysUser"`) is unrelated to the user's. `findTpcWorkerByIgId` only runs for `SYNC_HT` users. A `SYNC_HT` user with no TPC record is common on QA test data, but means a broken sync link in production. The old `dtvd_hammertech` database is not used.

**Recommended index:** `dtvd_third_party_connector.workers` `{ ig_id: 1 }` (or `{ ig_id: 1, organization: 1 }`, matching the query's filter).

## Worker Sync Check (HammerTech workers)

The worker page's "Sync status" card (`SYNC_HT` workers only) compares the TPC record (source of truth) with every service's copy of the user, on demand: `checkWorkerSync` in [worker-sync-check.ts](../../src/actions/worker-sync-check.ts). Read-only and uncached.

- Data flow: TPC → `dtvd_employee.users` → `dtvd_analytics`, `dtvd_opensearch_v2`, `dtvd_rdat`, `dtvd_fatigue` `.users`. Every copy shares the employee user's `_id`.
- Which fields each copy stores, and so gets compared, is one config: `SYNC_COPIES` in [copies.ts](../../src/domain/worker-sync/copies.ts). The rules (names normalised, emails case-insensitive, phones by trailing digits, photo by URL path, organisation as a string) are in [compare.ts](../../src/domain/worker-sync/compare.ts), with unit tests (`npm test`).
- Audit fields (`updatedAt`, `updatedBy`, `_version`, `__v`, `schemaVersion`, `meta`, `createdBy`, `local`, `roles`) are never compared; each service writes its own.
- A downstream mismatch with the same wrong value as employee is labelled "inherited from employee": fix TPC → employee first.
- Database names come from `tenantDatabaseName(service)` (tenant `DtVd`, override with `DATABASE_TENANT`). The four extra databases are reached on the same connection via `useDb`, so **the Mongo user Nexus connects with needs read access to all four**. A copy it can't read shows as an ERROR row; the others still run.

## Access Keys

**AccessKey / `accesskeys`** (`dtvd_employee`): a worker's cards, temporary passes, emergency releases and fingerprints, shown read-only on the worker detail page by `listAccessKeysByUser` in [workers.ts](../../src/domain/workers.ts).

- Linked by `user` (an **ObjectId**, unlike TPC's string `ig_id`) and scoped by `organization`; `deleted: true` rows are left out.
- `kind`: `ACCESS` (Card), `TEMPORARY_PASS`, `EMERGENCY_RELESE` (sic — matched exactly), `FINGER_PRINT`.
- `availableFrom`/`availableTo` are ISO **strings**, possibly null (null = no bound).
- **Secrets — never select or return:** `qr.token`, `qr.qrText`, `fingerPrintData.encoding`. `qr.imageKey` is skipped too until S3 key resolution is decided. The query uses an explicit projection (`ACCESS_KEY_FIELDS` in [access-keys.ts](../../src/domain/access-keys.ts)) instead of the usual whole lean doc, and the schema doesn't declare these fields at all.
- Displayed status (`accessKeyDisplayStatus`), checked in order: Suspended → Inactive (`parentStatus: false`) → Not yet valid → Expired → Active → raw status. Source uses the same `createdBy` rules as workers (`creatorSource`).

**Recommended index:** `dtvd_employee.accesskeys` `{ user: 1 }`.

## Pair Relationship

Pair is a **relational join document**, not a tree node — it references `organization`, `site`, `gate`, and optional `entry`/`exit`/`device`. A gate is actually served by _two_ pair documents sharing the same `gate` id: one with `device` set to the IoT controller, one with `entry`/`exit` set to the traffic (FR/HAC) devices — see [gates/connectivity.ts](../../src/domain/gates/connectivity.ts)'s `classifyGateConnectivity`, which joins the two from data a gate page already loads.

UI consumption:

- Gate pages render devices, related Pairs, and a live-connectivity panel: [gates/[gateId]/page.tsx](../../src/app/dashboard/gates/[gateId]/page.tsx), [gate-connectivity-section.tsx](../../src/app/dashboard/gates/[gateId]/_components/gate-connectivity-section.tsx).
- Device pages render the Pair relationship and the paired partner device: [devices/[deviceId]/page.tsx](../../src/app/dashboard/devices/[deviceId]/page.tsx).
- The hierarchy sidebar only enumerates `organisation`, `site`, `gate`, and `device`: [hierarchy.tsx](../../src/components/dashboard/hierarchy.tsx).

## Naming Mismatches

- `Organisation`/`organisation` in code versus `organizations` in the collection name.
- `ACCESS_CONTOLLER` is the real device `kind` value stored in the database (missing an "R") — not a typo introduced by this codebase; `ISAPI_POLLABLE_KINDS` matches it verbatim on purpose.
- Raw site fields use legacy spellings — `consolidate_check_in`, `checkisSignInBlocked`, `hammertech_legibleKey_customfield` — normalized to `consolidateCheckIn`, `checkIsSignInBlocked`, `hammertechLegibleKeyCustomField` in the serialized type.
- The raw schema uses `ACL`/`systemACL`; the client type uses `aclCount`/`systemAclCount`.
- `dtvd_employee.actions.device` is not a device id — it's a `pairs` id. The real device id comes from `dtvd_iot`'s `DeviceEvent` via a shared `_id`.
