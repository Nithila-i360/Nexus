import 'server-only';
import { cache } from 'react';
import { Types, type PipelineStage } from 'mongoose';
import {
  coreDatabaseModel,
  type DeviceDoc,
  type OrganisationDoc,
  type SiteDoc,
} from '@/domain/database/models/core';
import {
  employeeDatabaseModel,
  type ActionDoc,
} from '@/domain/database/models/employee';
import {
  iotDatabaseModel,
  type DeviceEventDoc,
} from '@/domain/database/models/iot';
import { isObjectId } from '@/domain/database/ids';
import { idString } from '@/domain/database/normalize';
import { paginate } from '@/server/pagination/paginate';

// ---- Actions (real backend for Site/Gate/Device/Org/Worker Actions
// sections)
//
// Reads dtvd_employee.actions — see database/models/employee.ts's Action
// schema comment for the collection shape and why `device` on that
// document is NOT the real device id. Resolving the real device
// cross-references dtvd_iot.actions (same `_id` values, see
// database/models/iot.ts's DeviceEvent comment).
//
// INDEXING (proposed, not yet created — this codebase intentionally runs
// with `autoIndex: false`, see connection.ts, so these have to be created
// explicitly on the cluster, which is outside what an app-code change
// should do unattended):
//
//   use dtvd_employee
//   // For the per-row LIST queries (getSiteActions/getWorkerActions),
//   // where `kind` is a genuine equality filter once someone picks one
//   // in TableFilterBar — Equality(scope), Equality(kind), Range(time):
//   db.actions.createIndex({ site: 1, kind: 1, time: -1 })
//   db.actions.createIndex({ gate: 1, kind: 1, time: -1 })
//   db.actions.createIndex({ user: 1, kind: 1, time: -1 })
//   db.actions.createIndex({ site: 1, time: -1 })
//   db.actions.createIndex({ gate: 1, time: -1 })
//   db.actions.createIndex({ organization: 1, time: -1 })
//   db.actions.createIndex({ user: 1, time: -1 })
//
//   // For the range-only TOTALS/rollup aggregations
//   // (getSiteActionTotals/getOrgActionTotals/getOrgSiteSummaries/
//   // getWorkerActionTotals): these never filter by `kind` — the
//   // `$match` is scope+time only, `kind` (and, for the org rollup,
//   // `site`) is only ever READ inside `$group`'s `$cond`/`_id`. A
//   // field that's read but not filtered/sorted belongs AFTER the
//   // range field, not between the equality and range fields (ESR
//   // rule) — putting it in the middle, as the LIST indexes above
//   // correctly do for a REAL kind filter, would instead break the
//   // ability to range-scan `time` for these totals queries. Without
//   // these, the totals functions still return correct numbers (they
//   // fall back to the plain `{scope,time}` index above for the scan)
//   // but fetch the full document per matched row to read
//   // kind/site — these make that fetch unnecessary:
//   db.actions.createIndex({ site: 1, time: -1, kind: 1 })
//   db.actions.createIndex({ gate: 1, time: -1, kind: 1 })
//   db.actions.createIndex({ organization: 1, time: -1, site: 1, kind: 1 })
//   db.actions.createIndex({ user: 1, time: -1, kind: 1 })
//
//   use dtvd_iot
//   db.actions.createIndex(
//     { entry: 1, time: -1 },
//     { partialFilterExpression: { entry: { $type: 'string' } } },
//   )
//   db.actions.createIndex(
//     { exit: 1, time: -1 },
//     { partialFilterExpression: { exit: { $type: 'string' } } },
//   )
//
// Every function below is written to hit exactly one of these as a
// left-prefix — NEVER stacking narrower+wider scope fields together
// (e.g. a gate-scoped query filters by `gate` alone, not `site` AND
// `gate` — a gate already belongs to exactly one site, so adding the
// site term back in only adds a field the target index doesn't have,
// working against it instead of with it). Concretely — `time` is
// always the range field, `kind` is EQUALITY (filtered) on the LIST
// functions but READ-ONLY (covering) on the TOTALS functions, hence
// the different field order between the two index groups above:
//   - Site-level list (getSiteActions, no gateId scope): `{site[, kind], time}`.
//     Site-level totals (getSiteActionTotals): `{site, time[, kind]}`.
//     Organization is deliberately NOT added to either, even though
//     every action carries one; site already implies it.
//   - Gate-level (same functions, gateId scope set): `{gate[, kind], time}`
//     (list) / `{gate, time[, kind]}` (totals) — site is deliberately
//     dropped once gate narrows further.
//   - Organization-level rollups (getOrgActionTotals/getOrgSiteSummaries):
//     `{organization, time[, site][, kind]}` — no kind-filtered list
//     exists at this level, so there's no equality-kind index here at
//     all, only the covering one (`site` too, for the per-site group-by
//     in getOrgSiteSummaries).
//   - Worker-level (getWorkerActions/getWorkerActionTotals):
//     `{user[, kind], time}` (list) / `{user, time[, kind]}` (totals) —
//     no site/org/gate term at all; a worker's actions can span several
//     sites.
//   - Device-level (getDeviceActions/getDeviceActionTotals) doesn't use
//     any of the dtvd_employee indexes above at all for its device
//     narrowing — see that section's own comment further down.

/**
 * The six standard time windows every Actions view can filter by.
 * This exact list backs the Select in ActionsRangeSelect — if you add a
 * range here, it shows up there automatically.
 */
export type ActionTimeRange =
  'today' | 'past24h' | 'past3d' | 'pastWeek' | 'pastMonth' | 'allTime';

/**
 * rangeStart — pure date math for turning an ActionTimeRange into an
 * actual lower-bound Date. `null` for 'allTime' means "no lower bound,"
 * which every caller already treats as "don't add a time filter term"
 * rather than a missing case. `now` defaults to the real current time but
 * is accepted as a parameter so tests can pass a fixed reference time.
 */
export function rangeStart(
  range: ActionTimeRange,
  now: Date = new Date(),
): Date | null {
  switch (range) {
    case 'today': {
      // Midnight of the current day, not "24 hours ago" — Today means
      // the calendar day so far, distinct from past24h below.
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return start;
    }
    case 'past24h':
      return new Date(now.getTime() - 24 * 60 * 60 * 1000);
    case 'past3d':
      return new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    case 'pastWeek':
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case 'pastMonth':
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case 'allTime':
      return null;
  }
}

/**
 * A resolved reference to another entity (user, gate, device, etc).
 * Mirrors the existing `Ref` type in `types/database.ts` — duplicated
 * here rather than imported so this file has zero dependency on the
 * global types module.
 */
export interface ActionRef {
  id: string;
  name: string;
}

/**
 * The literal `kind` value as it exists in the database. Deliberately
 * NOT a closed union of just 'CHECK_IN' | 'CHECK_OUT' — real data also
 * has 'EMERGENCY_RELESE' and 'TEMPORARY_RELESE' (note: misspelled
 * "RELEASE" in the actual source collections, kept as-is since we must
 * render the real value, never a cleaned-up label). The `(string & {})`
 * trick keeps autocomplete for the two common values while still
 * accepting any other string, so a new kind added upstream doesn't
 * become a type error here.
 */
export type ActionKind = 'CHECK_IN' | 'CHECK_OUT' | (string & {});

/**
 * A single action/event row as the UI consumes it — already resolved
 * (device/employer/gate etc. are {id, name} pairs, not raw ObjectIds).
 * Resolution happens server-side, in resolveActionRows/
 * resolveWorkerActionRows/resolveDeviceActionRows below.
 */
export interface Action {
  id: string;
  organization: ActionRef;
  site: ActionRef;
  gate: ActionRef;
  /**
   * Nullable — resolved via a cross-database join against dtvd_iot's
   * own `actions` collection (see resolveDeviceIds below); not every
   * action has a matching row there.
   */
  device: ActionRef | null;
  user: ActionRef;
  userType: string;
  employer: ActionRef;
  jobRole: ActionRef;
  /**
   * The assignment this action happened under. Every action has one in
   * the real data (same always-present treatment as employer/jobRole)
   * even though today only the Worker Profile's Project filter reads
   * it — no page displays it as a table column.
   */
  project: ActionRef;
  kind: ActionKind;
  time: string; // ISO 8601
}

/** Aggregated counts behind the 4-card KPI row for a given range. */
export interface ActionTotals {
  total: number;
  checkIns: number;
  checkOuts: number;
  other: number;
}

/**
 * Device-level KPI shape — Device pages don't get the standard 4-card
 * Total/Check-Ins/Check-Outs/Other row (see DeviceKpiCardRow's own doc
 * comment for why: a device's identity on dtvd_iot.actions is
 * entry-or-exit, not CHECK_IN/CHECK_OUT — that distinction lives on
 * the dtvd_employee side, which the device-scoped query deliberately
 * never has to touch just to render these 3 cards). `all` is `entry +
 * exit`, not a separately-counted total.
 */
export interface DeviceActionTotals {
  all: number;
  entry: number;
  exit: number;
}

/**
 * The query shape sent to the actions list Server Actions. `range` is
 * always present (comes from ActionsRangeProvider); the rest come from
 * TableFilterBar's local state.
 *
 * No `userId`/user filter here on purpose — "which user" is either not
 * a dimension a page filters by at all (Site/Gate/Device tables), or
 * it's the page's own fixed scope rather than a user-picked filter
 * (Worker Profile — see getWorkerActions, which takes the worker id as
 * part of the scope object, the same way Site/Gate/Device already bake
 * their own scope ids into the scope rather than routing them through
 * this query shape).
 */
export interface ActionQuery {
  range: ActionTimeRange;
  kind?: ActionKind | 'ALL' | 'OTHER';
  sort?: 'newest' | 'oldest';
  /** Worker Profile only — filters by a specific assignment/project. */
  projectId?: string;
  /**
   * ISO time the range is measured back from, fixed by the client when the
   * list starts: the cursor is signed over the filter, so a window that
   * moved with the clock would reset every Load more to page 1.
   */
  asOf?: string;
  cursor?: string | null;
  /** Rows per page, capped at ACTIONS_PAGE_SIZE (the default). Previous/
   *  Next tables ask for fewer than the scroll-to-load ones. */
  limit?: number;
}

/** One page of results: the shared `ForwardPage` shape `useCursorList` reads. */
export interface ActionsPage {
  items: Action[];
  next: string | null;
}

const EMPTY_ACTIONS: ActionsPage = { items: [], next: null };

/** The range's lower bound, measured from `asOf` when the client sent one. */
function queryStart(query: Pick<ActionQuery, 'range' | 'asOf'>) {
  const asOf = query.asOf ? new Date(query.asOf) : null;
  return rangeStart(
    query.range,
    asOf && !Number.isNaN(asOf.getTime()) ? asOf : undefined,
  );
}

/** One site's aggregate activity for the currently selected range —
 *  one row in the Org page's Top Active Sites Hybrid Bar List. */
export interface SiteSummary {
  siteId: string;
  siteName: string;
  total: number;
  checkIns: number;
  checkOuts: number;
  other: number;
}

/**
 * The six standard cap sizes from the Chart/List Control Bar spec.
 * 'all' means no cap — every site in the organisation, however many
 * that is.
 */
export type DisplayLimit = 5 | 10 | 15 | 25 | 50 | 'all';

function kindFilterTerms(
  kind: Pick<ActionQuery, 'kind'>['kind'],
): Record<string, unknown>[] {
  if (kind === 'OTHER') return [{ kind: { $nin: ['CHECK_IN', 'CHECK_OUT'] } }];
  if (kind && kind !== 'ALL') return [{ kind }];
  return [];
}

const ACTIONS_PAGE_SIZE = 25;

const pageLimit = ({ limit }: ActionQuery) =>
  limit && Number.isInteger(limit)
    ? Math.min(Math.max(limit, 1), ACTIONS_PAGE_SIZE)
    : ACTIONS_PAGE_SIZE;

/**
 * Site and Gate pages share getSiteActions/getSiteActionTotals below,
 * narrowed by this one optional field — see the indexing comment above
 * for why gate-scoped queries filter by `gate` ALONE (never `site` AND
 * `gate` together) once this is set. Kept as a named object (rather
 * than a trailing positional param) so a future narrowing dimension
 * can't end up transposed with another at a call site.
 */
interface ActionScope {
  gateId?: string;
}

/**
 * `kind`/`projectId` filter server-side: 'OTHER' means "kind is
 * neither CHECK_IN nor CHECK_OUT," not a fixed list — `$nin` expresses
 * that directly (see kindFilterTerms above, shared with every other
 * scope's match filter below). `projectId` is an exact-id match
 * (`assignment` is what ActionQuery calls `projectId` — see
 * database/models/employee.ts's Action schema; there is no separate
 * "project" entity in the real schema, an assignment IS the project
 * reference). Every reference field on the real schema is a plain
 * ObjectId (unlike the old mock layer), so a plain equality filter is
 * enough — no `field`/`field._id`/`field.id` variant matching needed.
 */
function actionMatchFilter(
  siteId: string,
  query: Pick<ActionQuery, 'range' | 'asOf' | 'kind' | 'projectId'>,
  scope: ActionScope = {},
) {
  const filters: Record<string, unknown>[] =
    scope.gateId && isObjectId(scope.gateId)
      ? [{ gate: scope.gateId }]
      : [{ site: siteId }];
  const start = queryStart(query);
  if (start) filters.push({ time: { $gte: start } });
  filters.push(...kindFilterTerms(query.kind));
  if (query.projectId && isObjectId(query.projectId))
    filters.push({ assignment: query.projectId });
  return filters.length === 1 ? filters[0] : { $and: filters };
}

export function objectIdsOf(values: unknown[]): Types.ObjectId[] {
  return [
    ...new Set(
      values.flatMap((value) => {
        const id = idString(
          value as Types.ObjectId | string | null | undefined,
        );
        return id && isObjectId(id) ? [id] : [];
      }),
    ),
  ].map((id) => new Types.ObjectId(id));
}

type RawDocument = Record<string, unknown>;

/**
 * Resolves each action's real device id by cross-referencing the IoT
 * database's own `actions` collection (dtvd_iot — different database,
 * same collection name, same `_id` values — see database/models/iot.ts's
 * DeviceEvent comment). `entry` wins over `exit` when a legacy row has
 * both set, per instruction; returns null (not an error) for any action
 * id with no matching row.
 */
async function resolveDeviceIds(
  actionIds: Types.ObjectId[],
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  if (!actionIds.length) return result;
  const raw = (await iotDatabaseModel('DeviceEvent')
    .find({ _id: { $in: actionIds } })
    .lean()
    .exec()) as unknown as DeviceEventDoc[];
  for (const row of raw) {
    const id = idString(row._id);
    if (!id) continue;
    result.set(id, idString(row.entry) ?? idString(row.exit) ?? null);
  }
  return result;
}

/** name-lookup Map builder shared by every reference resolved below —
 *  batch `find({_id: {$in: ids}})` once per reference kind per page,
 *  not once per row (same batching shape workers.ts uses for employer
 *  resolution). */
/**
 * Structural rather than `Model<T>`: Mongoose's Model type has several
 * more type params derived from the doc type, and re-deriving them
 * through a fresh generic doesn't round-trip cleanly against a concrete
 * `coreDatabaseModel('X')`/`employeeDatabaseModel('X')` result — a known
 * Mongoose+TS friction point, not worth fighting for a helper that only
 * ever calls `.find().lean().exec()`.
 */
interface FindableModel {
  find(filter: Record<string, unknown>): {
    lean(): { exec(): Promise<unknown> };
  };
}

async function nameLookup(
  databaseModel: FindableModel,
  ids: Types.ObjectId[],
  nameField: string,
  fallback: string,
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const raw = (await databaseModel
    .find({ _id: { $in: ids } })
    .lean()
    .exec()) as unknown as RawDocument[];
  return new Map(
    raw.flatMap((item) => {
      const id = idString(item._id as Types.ObjectId | string | undefined);
      const name = item[nameField];
      return id
        ? [[id, typeof name === 'string' ? name : fallback] as const]
        : [];
    }),
  );
}

/**
 * Turns a page of raw dtvd_employee.actions documents into the UI's
 * `Action` shape, resolving every reference field in batch (not N+1 —
 * one query per reference KIND for the whole page, same discipline
 * workers.ts uses for employer names).
 */
async function resolveActionRows(
  raw: ActionDoc[],
  organization: ActionRef,
  site: ActionRef,
): Promise<Action[]> {
  if (!raw.length) return [];
  const actionIds = raw.map((row) => row._id);
  const [gateNames, userNames, employerNames, jobRoleNames, deviceByAction] =
    await Promise.all([
      nameLookup(
        coreDatabaseModel('Gate'),
        objectIdsOf(raw.map((r) => r.gate)),
        'name',
        'Unnamed gate',
      ),
      nameLookup(
        employeeDatabaseModel('User'),
        objectIdsOf(raw.map((r) => r.user)),
        'fullName',
        'Unnamed worker',
      ),
      nameLookup(
        employeeDatabaseModel('Employer'),
        objectIdsOf(raw.map((r) => r.employer)),
        'name',
        'Unnamed employer',
      ),
      nameLookup(
        employeeDatabaseModel('JobRole'),
        objectIdsOf(raw.map((r) => r.jobRole)),
        'name',
        'Unnamed role',
      ),
      resolveDeviceIds(actionIds),
    ]);
  // Second round-trip: device NAMEs, only for the device ids the first
  // round actually resolved (most rows resolve to a handful of distinct
  // devices, not one per row).
  const deviceIds = objectIdsOf([...deviceByAction.values()]);
  const deviceNames = await nameLookup(
    coreDatabaseModel('Device'),
    deviceIds,
    'name',
    'Unnamed device',
  );

  return raw.flatMap((row) => {
    const id = idString(row._id)!;
    const gateId = idString(row.gate);
    const userId = idString(row.user);
    const employerId = idString(row.employer);
    const jobRoleId = idString(row.jobRole);
    const assignmentId = idString(row.assignment);
    if (!gateId || !userId || !employerId || !jobRoleId) return [];
    const deviceId = deviceByAction.get(id) ?? null;
    return [
      {
        id,
        organization,
        site,
        gate: { id: gateId, name: gateNames.get(gateId) ?? 'Unnamed gate' },
        device: deviceId
          ? {
              id: deviceId,
              name: deviceNames.get(deviceId) ?? 'Unnamed device',
            }
          : null,
        user: { id: userId, name: userNames.get(userId) ?? 'Unnamed worker' },
        userType: row.userType,
        employer: {
          id: employerId,
          name: employerNames.get(employerId) ?? 'Unnamed employer',
        },
        jobRole: {
          id: jobRoleId,
          name: jobRoleNames.get(jobRoleId) ?? 'Unnamed role',
        },
        // Assignments have no name field of their own in the real schema
        // (see database/models/employee.ts's Action comment) — the id is
        // the best available label until the Worker Profile's Project
        // filter needs a nicer one, at which point it'll derive it from
        // the assignment's own employer/jobRole rather than this
        // function inventing a name.
        project: assignmentId
          ? { id: assignmentId, name: assignmentId }
          : { id: '', name: '—' },
        kind: row.kind,
        time: row.time.toISOString(),
      },
    ];
  });
}

export const getSiteActions = cache(
  async (
    organizationId: string,
    siteId: string,
    query: ActionQuery,
    /** Optional — narrows to one gate within the site. See
     *  actionMatchFilter's own comment; this is what the Gate page's
     *  Actions section passes. Device scoping is a separate function
     *  entirely now — see getDeviceActions further down. */
    scope: ActionScope = {},
  ): Promise<ActionsPage> => {
    if (!isObjectId(organizationId) || !isObjectId(siteId))
      return EMPTY_ACTIONS;
    const [organisation, site] = await Promise.all([
      coreDatabaseModel('Organisation')
        .findOne({ _id: organizationId })
        .lean()
        .exec() as Promise<OrganisationDoc | null>,
      coreDatabaseModel('Site')
        .findOne({ _id: siteId })
        .lean()
        .exec() as Promise<SiteDoc | null>,
    ]);
    if (!organisation || !site) return EMPTY_ACTIONS;

    const page = await paginate<ActionDoc>(employeeDatabaseModel('Action'), {
      name: 'site-actions',
      filter: actionMatchFilter(siteId, query, scope),
      sort: { field: 'time', dir: query.sort === 'oldest' ? 1 : -1 },
      cursor: query.cursor,
      limit: pageLimit(query),
    });
    const items = await resolveActionRows(
      page.items,
      { id: organisation._id.toString(), name: organisation.name },
      { id: site._id.toString(), name: site.name },
    );
    return { items, next: page.next };
  },
);

/**
 * KPI totals — deliberately NOT affected by kind/sort/project (same
 * "KPI cards are range-only, table filters don't touch them" contract
 * this feature has always had), only `range`.
 *
 * COST NOTE: this is a `$group` aggregation that has to visit every
 * document matching the scope (+time range), which for 'allTime' on a
 * busy site means the full history — there's no way to answer "how
 * many total" without touching every matching row once, index or not.
 * What an index changes is HOW that visiting happens: `{site,time}` /
 * `{gate,time}` (see this file's top comment) let Mongo jump straight
 * to this scope's matching range instead of a full collection scan.
 * This query never filters by `kind` (it's only read inside `$group`'s
 * `$cond`), so it's the TOTALS-group indexes — `{site,time,kind}` /
 * `{gate,time,kind}`, `kind` trailing, not the `{site,kind,time}` /
 * `{gate,kind,time}` pair getSiteActions (the list) uses — that let
 * MongoDB answer the whole `$group` from the index alone as a
 * "covered query," without fetching the actual documents. Not created
 * by this code — changing a live cluster's index set is outside what
 * an app-code change should do unattended; see this file's own
 * top-of-file comment for the exact commands.
 */
export const getSiteActionTotals = cache(
  async (
    organizationId: string,
    siteId: string,
    range: ActionTimeRange,
    /** Optional — same gate narrowing as getSiteActions above. */
    scope: ActionScope = {},
  ): Promise<ActionTotals> => {
    if (!isObjectId(siteId))
      return { total: 0, checkIns: 0, checkOuts: 0, other: 0 };
    const filter = actionMatchFilter(siteId, { range }, scope);
    return aggregateActionTotals(filter);
  },
);

/**
 * Shared by getSiteActionTotals/getOrgActionTotals/getWorkerActionTotals:
 * the exact same `$match` + `$group` shape,
 * just against a pre-built filter. Kept as one function so all these
 * totals aggregations can never drift apart in shape.
 */
async function aggregateActionTotals(
  filter: Record<string, unknown>,
): Promise<ActionTotals> {
  const [result] = (await employeeDatabaseModel('Action')
    .aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          checkIns: { $sum: { $cond: [{ $eq: ['$kind', 'CHECK_IN'] }, 1, 0] } },
          checkOuts: {
            $sum: { $cond: [{ $eq: ['$kind', 'CHECK_OUT'] }, 1, 0] },
          },
        },
      },
    ])
    .exec()) as { total: number; checkIns: number; checkOuts: number }[];
  const total = result?.total ?? 0;
  const checkIns = result?.checkIns ?? 0;
  const checkOuts = result?.checkOuts ?? 0;
  return { total, checkIns, checkOuts, other: total - checkIns - checkOuts };
}

// ---- Organisation-level rollup (Org page's KPI header + Top Active
// Sites list) — `{organization, time}` for the match (never
// organization+site stacked together), `{organization,time,site,kind}`
// to also cover `$group` (see this file's top comment for why
// `site`/`kind` trail `time` here rather than sitting in front of it).

/** KPI header for the Org page's Actions Summary section. */
export const getOrgActionTotals = cache(
  async (
    organizationId: string,
    range: ActionTimeRange,
  ): Promise<ActionTotals> => {
    if (!isObjectId(organizationId))
      return { total: 0, checkIns: 0, checkOuts: 0, other: 0 };
    const filters: Record<string, unknown>[] = [
      { organization: organizationId },
    ];
    const start = rangeStart(range);
    if (start) filters.push({ time: { $gte: start } });
    return aggregateActionTotals({ $and: filters });
  },
);

/**
 * Top Active Sites — groups an org's actions by site, sums
 * total/checkIns/checkOuts/other per site, sorts descending by total,
 * caps to `limit`. Same `{organization, time}` match as
 * getOrgActionTotals above (one extra `$group`+`$sort`+`$limit` on
 * top), then one batched Site name lookup for the (at most `limit`)
 * distinct site ids the aggregation actually returned. This `$group`
 * additionally reads `$site` (its `_id`) on top of `$kind` — the
 * `{organization,time,site,kind}` covering index (see this file's top
 * comment) is what both this and getOrgActionTotals above need to
 * avoid a per-row document fetch; without it they still return correct
 * numbers, just via scope+time index narrowing plus a document fetch
 * per matched row.
 */
export const getOrgSiteSummaries = cache(
  async (
    organizationId: string,
    range: ActionTimeRange,
    limit: DisplayLimit,
  ): Promise<SiteSummary[]> => {
    if (!isObjectId(organizationId)) return [];
    const filters: Record<string, unknown>[] = [
      { organization: organizationId },
    ];
    const start = rangeStart(range);
    if (start) filters.push({ time: { $gte: start } });
    const pipeline: PipelineStage[] = [
      { $match: { $and: filters } },
      {
        $group: {
          _id: '$site',
          total: { $sum: 1 },
          checkIns: {
            $sum: { $cond: [{ $eq: ['$kind', 'CHECK_IN'] }, 1, 0] },
          },
          checkOuts: {
            $sum: { $cond: [{ $eq: ['$kind', 'CHECK_OUT'] }, 1, 0] },
          },
        },
      },
      { $sort: { total: -1 } },
    ];
    if (limit !== 'all') pipeline.push({ $limit: limit });
    const rows = (await employeeDatabaseModel('Action')
      .aggregate(pipeline)
      .exec()) as {
      _id: unknown;
      total: number;
      checkIns: number;
      checkOuts: number;
    }[];
    const siteNames = await nameLookup(
      coreDatabaseModel('Site'),
      objectIdsOf(rows.map((row) => row._id)),
      'name',
      'Unnamed site',
    );
    return rows.flatMap((row) => {
      const siteId = idString(row._id as Types.ObjectId | string | undefined);
      return siteId
        ? [
            {
              siteId,
              siteName: siteNames.get(siteId) ?? 'Unnamed site',
              total: row.total,
              checkIns: row.checkIns,
              checkOuts: row.checkOuts,
              other: row.total - row.checkIns - row.checkOuts,
            },
          ]
        : [];
    });
  },
);

// ---- Worker-level (Worker Profile page's Actions section) —
// `{user[, kind], time}`, no site/gate/organization term at all: a
// worker's own actions can span several sites (see getWorker's own
// doc comment on why a worker can have several `assignments`), so
// unlike Site/Gate this scope has no single parent field to narrow by.

/**
 * Per-row resolver for Worker Profile — the one meaningful difference
 * from resolveActionRows above: `site` VARIES per row here (a worker
 * isn't fixed to one site the way Site/Gate pages are), so it's
 * batch-resolved like every other reference, while `user` is the
 * opposite — fixed for every row (the caller already knows exactly
 * who this worker is), so it's passed straight through with no lookup
 * at all.
 */
async function resolveWorkerActionRows(
  raw: ActionDoc[],
  organization: ActionRef,
  worker: ActionRef,
): Promise<Action[]> {
  if (!raw.length) return [];
  const actionIds = raw.map((row) => row._id);
  const [siteNames, gateNames, employerNames, jobRoleNames, deviceByAction] =
    await Promise.all([
      nameLookup(
        coreDatabaseModel('Site'),
        objectIdsOf(raw.map((r) => r.site)),
        'name',
        'Unnamed site',
      ),
      nameLookup(
        coreDatabaseModel('Gate'),
        objectIdsOf(raw.map((r) => r.gate)),
        'name',
        'Unnamed gate',
      ),
      nameLookup(
        employeeDatabaseModel('Employer'),
        objectIdsOf(raw.map((r) => r.employer)),
        'name',
        'Unnamed employer',
      ),
      nameLookup(
        employeeDatabaseModel('JobRole'),
        objectIdsOf(raw.map((r) => r.jobRole)),
        'name',
        'Unnamed role',
      ),
      resolveDeviceIds(actionIds),
    ]);
  const deviceNames = await nameLookup(
    coreDatabaseModel('Device'),
    objectIdsOf([...deviceByAction.values()]),
    'name',
    'Unnamed device',
  );

  return raw.flatMap((row) => {
    const id = idString(row._id)!;
    const siteId = idString(row.site);
    const gateId = idString(row.gate);
    const employerId = idString(row.employer);
    const jobRoleId = idString(row.jobRole);
    const assignmentId = idString(row.assignment);
    if (!siteId || !gateId || !employerId || !jobRoleId) return [];
    const deviceId = deviceByAction.get(id) ?? null;
    return [
      {
        id,
        organization,
        site: { id: siteId, name: siteNames.get(siteId) ?? 'Unnamed site' },
        gate: { id: gateId, name: gateNames.get(gateId) ?? 'Unnamed gate' },
        device: deviceId
          ? {
              id: deviceId,
              name: deviceNames.get(deviceId) ?? 'Unnamed device',
            }
          : null,
        user: worker,
        userType: row.userType,
        employer: {
          id: employerId,
          name: employerNames.get(employerId) ?? 'Unnamed employer',
        },
        jobRole: {
          id: jobRoleId,
          name: jobRoleNames.get(jobRoleId) ?? 'Unnamed role',
        },
        project: assignmentId
          ? { id: assignmentId, name: assignmentId }
          : { id: '', name: '—' },
        kind: row.kind,
        time: row.time.toISOString(),
      },
    ];
  });
}

function workerActionMatchFilter(
  workerId: string,
  query: Pick<ActionQuery, 'range' | 'asOf' | 'kind' | 'projectId'>,
) {
  const filters: Record<string, unknown>[] = [{ user: workerId }];
  const start = queryStart(query);
  if (start) filters.push({ time: { $gte: start } });
  filters.push(...kindFilterTerms(query.kind));
  if (query.projectId && isObjectId(query.projectId))
    filters.push({ assignment: query.projectId });
  return filters.length === 1 ? filters[0] : { $and: filters };
}

export const getWorkerActions = cache(
  async (
    organizationId: string,
    workerId: string,
    workerName: string,
    query: ActionQuery,
  ): Promise<ActionsPage> => {
    if (!isObjectId(organizationId)) return EMPTY_ACTIONS;
    const organisation = (await coreDatabaseModel('Organisation')
      .findOne({ _id: organizationId })
      .lean()
      .exec()) as OrganisationDoc | null;
    if (!organisation) return EMPTY_ACTIONS;
    const page = await paginate<ActionDoc>(employeeDatabaseModel('Action'), {
      name: 'worker-actions',
      filter: workerActionMatchFilter(workerId, query),
      sort: { field: 'time', dir: query.sort === 'oldest' ? 1 : -1 },
      cursor: query.cursor,
      limit: pageLimit(query),
    });
    const items = await resolveWorkerActionRows(
      page.items,
      { id: organisation._id.toString(), name: organisation.name },
      { id: workerId, name: workerName },
    );
    return { items, next: page.next };
  },
);

/** KPI header for the Worker Profile page — All Time included, since
 *  `{user,time}` (and, for full $group coverage, `{user,time,kind}` —
 *  `kind` trailing, not the `{user,kind,time}` getWorkerActions' list
 *  query uses) make every range equally index-backed for one worker's
 *  (comparatively small) history. */
export const getWorkerActionTotals = cache(
  async (workerId: string, range: ActionTimeRange): Promise<ActionTotals> =>
    aggregateActionTotals(workerActionMatchFilter(workerId, { range })),
);

// ---- Device-level (Device page's Actions section) — a completely
// different shape from every scope above. The primary
// (dtvd_employee.actions) document has no queryable device field at
// all (see database/models/employee.ts's Action schema comment) — the
// real device only shows up on dtvd_iot.actions, as an `entry` or
// `exit` string equal to the device id. So instead of "filter
// dtvd_employee.actions by device," this has to run backwards: page
// dtvd_iot.actions for this device's entry/exit hits FIRST (using the
// partial `{entry,time}`/`{exit,time}` indexes — see this file's top
// comment), THEN map that page's ids onto dtvd_employee.actions by
// `_id` alone (an exact id list needs no site/gate/organization term
// at all — the ids already fully identify the rows). Two queries, but
// each one hits its own dedicated index precisely, and — critically —
// the FIRST query is what's paginated, not the second: a page is
// always exactly `ACTIONS_PAGE_SIZE` iot-side hits, never "however
// many of a device's entire history happen to match," which is what
// keeps this bounded regardless of how long-lived a device is.
//
// Device ids on dtvd_iot.actions are always plain strings (see
// database/models/iot.ts's DeviceEvent schema comment) — never
// ObjectIds — so these queries compare against the plain string id
// directly, matching the partial indexes' own `{ $type: 'string' }`
// filter expression exactly, rather than a broader `$in` that would
// only muddy whether Mongo can prove the partial index covers the
// query.

/**
 * Device-level KPI totals — entirely on dtvd_iot.actions, entirely
 * separate from dtvd_employee.actions (no CHECK_IN/CHECK_OUT breakdown
 * here at all — see DeviceKpiCardRow's doc comment for why). Two
 * independent targeted counts, one per partial index, rather than one
 * `$or` aggregation — each hits its own index cleanly with no
 * OR-plan ambiguity.
 */
export const getDeviceActionTotals = cache(
  async (
    deviceId: string,
    range: ActionTimeRange,
  ): Promise<DeviceActionTotals> => {
    const deviceEventModel = iotDatabaseModel('DeviceEvent');
    const start = rangeStart(range);
    const scoped = (field: 'entry' | 'exit') => {
      const filters: Record<string, unknown>[] = [{ [field]: deviceId }];
      if (start) filters.push({ time: { $gte: start } });
      return filters.length === 1 ? filters[0] : { $and: filters };
    };
    const [entry, exit] = await Promise.all([
      deviceEventModel.countDocuments(scoped('entry')).exec(),
      deviceEventModel.countDocuments(scoped('exit')).exec(),
    ]);
    return { all: entry + exit, entry, exit };
  },
);

/**
 * The paginated half of the device query described in this file's top
 * comment — one page of dtvd_iot.actions `_id`s (sorted/cursored by
 * `time`, per the caller's chosen sort direction) for a device's
 * entry-or-exit hits. Returns ids only (`select({_id:1})`); the
 * caller resolves them against dtvd_employee.actions separately.
 */
async function resolveDeviceEventPage(
  deviceId: string,
  query: ActionQuery,
): Promise<{ ids: Types.ObjectId[]; next: string | null }> {
  const filters: Record<string, unknown>[] = [
    { $or: [{ entry: deviceId }, { exit: deviceId }] },
  ];
  const start = queryStart(query);
  if (start) filters.push({ time: { $gte: start } });
  const model = iotDatabaseModel('DeviceEvent');
  // paginate() reads whole documents; only `_id` and `time` are needed.
  const idsAndTimes = {
    find: (filter: Record<string, unknown>) =>
      model.find(filter).select({ _id: 1, time: 1 }),
  } as unknown as typeof model;
  const page = await paginate<DeviceEventDoc>(idsAndTimes, {
    name: 'device-actions',
    filter: { $and: filters },
    sort: { field: 'time', dir: query.sort === 'oldest' ? 1 : -1 },
    cursor: query.cursor,
    limit: pageLimit(query),
  });
  return { ids: page.items.map((row) => row._id), next: page.next };
}

/**
 * Device-table row resolver — deliberately NOT resolveActionRows
 * above: this table's device is already known (the page IS this
 * device, passed straight through, no lookup), and gate/site/
 * organization are the page's own fixed values too — only
 * user/employer/jobRole genuinely vary per row and need a batched
 * lookup. Skipping a second dtvd_iot round-trip here also matters:
 * resolveActionRows' own device resolution would re-query dtvd_iot for
 * the very ids this page already resolved FROM dtvd_iot one step
 * earlier — redundant work this scope is specifically trying to avoid
 * (see this file's top comment on why device pagination has to stay
 * lean).
 */
async function resolveDeviceActionRows(
  raw: ActionDoc[],
  organization: ActionRef,
  site: ActionRef,
  device: ActionRef,
): Promise<Action[]> {
  if (!raw.length) return [];
  const [gateNames, userNames, employerNames, jobRoleNames] = await Promise.all(
    [
      nameLookup(
        coreDatabaseModel('Gate'),
        objectIdsOf(raw.map((r) => r.gate)),
        'name',
        'Unnamed gate',
      ),
      nameLookup(
        employeeDatabaseModel('User'),
        objectIdsOf(raw.map((r) => r.user)),
        'fullName',
        'Unnamed worker',
      ),
      nameLookup(
        employeeDatabaseModel('Employer'),
        objectIdsOf(raw.map((r) => r.employer)),
        'name',
        'Unnamed employer',
      ),
      nameLookup(
        employeeDatabaseModel('JobRole'),
        objectIdsOf(raw.map((r) => r.jobRole)),
        'name',
        'Unnamed role',
      ),
    ],
  );
  return raw.flatMap((row) => {
    const id = idString(row._id)!;
    const gateId = idString(row.gate);
    const userId = idString(row.user);
    const employerId = idString(row.employer);
    const jobRoleId = idString(row.jobRole);
    const assignmentId = idString(row.assignment);
    if (!gateId || !userId || !employerId || !jobRoleId) return [];
    return [
      {
        id,
        organization,
        site,
        gate: { id: gateId, name: gateNames.get(gateId) ?? 'Unnamed gate' },
        device,
        user: { id: userId, name: userNames.get(userId) ?? 'Unnamed worker' },
        userType: row.userType,
        employer: {
          id: employerId,
          name: employerNames.get(employerId) ?? 'Unnamed employer',
        },
        jobRole: {
          id: jobRoleId,
          name: jobRoleNames.get(jobRoleId) ?? 'Unnamed role',
        },
        project: assignmentId
          ? { id: assignmentId, name: assignmentId }
          : { id: '', name: '—' },
        kind: row.kind,
        time: row.time.toISOString(),
      },
    ];
  });
}

/**
 * `query.kind` is accepted end-to-end (see TableFilterBar's
 * `disableKindFilter` doc comment for why the UI currently locks it to
 * 'ALL' anyway) — applied AFTER the id page is resolved, as an extra
 * term alongside `_id: {$in: ids}`, the same "narrow what's already a
 * small, exact id set" shape actionMatchFilter uses for `assignment`/
 * `projectId` elsewhere. A kind-filtered page can come back with fewer
 * than ACTIONS_PAGE_SIZE rows even though more dtvd_iot pages exist —
 * the same accepted quirk the 'OTHER' filter already has on Site/Gate
 * (see useActionsFeed's fetchUntilNonEmptyOrExhausted).
 */
export const getDeviceActions = cache(
  async (
    organizationId: string,
    siteId: string,
    deviceId: string,
    query: ActionQuery,
  ): Promise<ActionsPage> => {
    if (
      !isObjectId(organizationId) ||
      !isObjectId(siteId) ||
      !isObjectId(deviceId)
    )
      return EMPTY_ACTIONS;
    const [organisation, site, device] = await Promise.all([
      coreDatabaseModel('Organisation')
        .findOne({ _id: organizationId })
        .lean()
        .exec() as Promise<OrganisationDoc | null>,
      coreDatabaseModel('Site')
        .findOne({ _id: siteId })
        .lean()
        .exec() as Promise<SiteDoc | null>,
      coreDatabaseModel('Device')
        .findOne({ _id: deviceId })
        .lean()
        .exec() as Promise<DeviceDoc | null>,
    ]);
    if (!organisation || !site || !device) return EMPTY_ACTIONS;

    const { ids, next } = await resolveDeviceEventPage(deviceId, query);
    if (!ids.length) return { items: [], next };

    const kindFilters = kindFilterTerms(query.kind);
    const filter = kindFilters.length
      ? { $and: [{ _id: { $in: ids } }, ...kindFilters] }
      : { _id: { $in: ids } };
    const raw = (await employeeDatabaseModel('Action')
      .find(filter)
      .lean()
      .exec()) as unknown as ActionDoc[];
    // `$in` doesn't preserve `ids`' order — re-order to match the
    // dtvd_iot-side sort this page's ordering actually came from.
    const byRowId = new Map(
      raw.flatMap((row) => {
        const id = idString(row._id);
        return id ? [[id, row] as const] : [];
      }),
    );
    const ordered = ids.flatMap((objectId) => {
      const row = byRowId.get(objectId.toHexString());
      return row ? [row] : [];
    });

    const items = await resolveDeviceActionRows(
      ordered,
      { id: organisation._id.toString(), name: organisation.name },
      { id: site._id.toString(), name: site.name },
      { id: device._id.toString(), name: device.name },
    );
    return { items, next };
  },
);
