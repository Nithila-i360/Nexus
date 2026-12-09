import 'server-only';

import { cache } from 'react';
import { Types, type PipelineStage } from 'mongoose';
import { coreDatabaseModel } from '@/domain/database/models/core';
import { employeeDatabaseModel } from '@/domain/database/models/employee';
import { idString } from '@/domain/database/normalize';
import { objectIdsOf } from '@/domain/actions';

export type MonthsBack = 1 | 2 | 3 | 4 | 5;

export function reportWindow(
  monthsBack: MonthsBack,
  now: Date = new Date(),
): { windowStart: Date; currentMonthStart: Date } {
  const currentMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const windowStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1),
  );
  return { windowStart, currentMonthStart };
}

/** 'YYYY-MM' for every calendar month in [windowStart, currentMonthStart),
 *  oldest first — the fixed set of months a report evaluates. Computed once
 *  at generation time and stored on the report, since recomputing it later
 *  from "now" would drift if the report is viewed/exported after the month
 *  rolls over. */
export function monthsInWindow(
  monthsBack: MonthsBack,
  now: Date = new Date(),
): string[] {
  const { windowStart } = reportWindow(monthsBack, now);
  return Array.from({ length: monthsBack }, (_, i) => {
    const d = new Date(
      Date.UTC(windowStart.getUTCFullYear(), windowStart.getUTCMonth() + i, 1),
    );
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/** Preset options for the active-day threshold — the finance-approved
 *  default is 5. */
export type ActiveDaysThreshold = 3 | 4 | 5 | 6 | 7;

/** Preset options for where in the month the "last action" cutoff falls.
 *  'off' disables the cutoff entirely (day-count alone decides). The
 *  finance-approved default is 'third'. */
export type FinalCutoff = 'off' | 'quarter' | 'third' | 'half';

/** Fraction of the month that must have elapsed before a site's last
 *  action still counts — e.g. 'third' (the default) requires the last
 *  action to fall in the FINAL third of the month, so the cutoff starts
 *  at the 2/3 point. */
const CUTOFF_START_FRACTION: Record<Exclude<FinalCutoff, 'off'>, number> = {
  quarter: 3 / 4,
  third: 2 / 3,
  half: 1 / 2,
};

/**
 * A site is Active for a month only if BOTH hold: at least
 * `activeDaysThreshold` distinct active days that month, AND (unless the
 * cutoff is 'off') its last action that month falls at or after the
 * cutoff point (catches sites that were active for a few days early in
 * the month and then went quiet — those are Inactive even though they
 * technically "had activity"). The finance-approved defaults are
 * activeDaysThreshold=5, cutoff='third' (final third of the month);
 * day-count alone is not sufficient and undercounts false positives (a
 * site can clear 5 days by the middle of the month and still have gone
 * dark since).
 */
function isActiveMonth(
  activeDays: number,
  lastActionDate: Date,
  month: string,
  activeDaysThreshold: ActiveDaysThreshold,
  cutoff: FinalCutoff,
): boolean {
  if (activeDays < activeDaysThreshold) return false;
  if (cutoff === 'off') return true;
  const [year, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const cutoffStartsAt =
    Math.floor(CUTOFF_START_FRACTION[cutoff] * daysInMonth) + 1;
  return lastActionDate.getUTCDate() >= cutoffStartsAt;
}

export type SiteMonthStatus = 'active' | 'inactive';

/** One site's status for one month it had at least one action in. A month
 *  with zero actions for a site simply has no row — callers that need a
 *  blank cell for "no data" synthesize it against the full `monthsInWindow`
 *  list, rather than this function emitting an explicit blank state. */
export interface SiteMonthStatusRow {
  organizationId: string;
  organizationName: string;
  siteId: string;
  siteName: string;
  /** 'YYYY-MM' */
  month: string;
  activeDays: number;
  status: SiteMonthStatus;
}

interface SiteInfo {
  name: string;
  organizationId: string | null;
}

async function siteLookup(
  ids: Types.ObjectId[],
): Promise<Map<string, SiteInfo>> {
  if (!ids.length) return new Map();
  const raw = (await coreDatabaseModel('Site')
    .find({ _id: { $in: ids } })
    .select('name organization')
    .lean()
    .exec()) as unknown as {
    _id: unknown;
    name?: unknown;
    organization?: unknown;
  }[];
  return new Map(
    raw.flatMap((doc) => {
      const id = idString(doc._id as Types.ObjectId | string);
      if (!id) return [];
      return [
        [
          id,
          {
            name: typeof doc.name === 'string' ? doc.name : 'Unnamed site',
            organizationId:
              idString(
                doc.organization as Types.ObjectId | string | undefined,
              ) ?? null,
          },
        ] as const,
      ];
    }),
  );
}

async function organisationNameLookup(
  ids: Types.ObjectId[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const raw = (await coreDatabaseModel('Organisation')
    .find({ _id: { $in: ids } })
    .select('name')
    .lean()
    .exec()) as unknown as { _id: unknown; name?: unknown }[];
  return new Map(
    raw.flatMap((doc) => {
      const id = idString(doc._id as Types.ObjectId | string);
      return id
        ? [
            [
              id,
              typeof doc.name === 'string' ? doc.name : 'Unnamed organisation',
            ] as const,
          ]
        : [];
    }),
  );
}

export interface ActiveSitesReport {
  rows: SiteMonthStatusRow[];
  /** Every month this report evaluates, oldest first — includes months
   *  with zero rows below (no site had any activity that month at all). */
  evaluatedMonths: string[];
}

export const getActiveSitesReport = cache(async function getActiveSitesReport(
  organizationId: string | null,
  monthsBack: MonthsBack,
  activeDaysThreshold: ActiveDaysThreshold,
  finalCutoff: FinalCutoff,
): Promise<ActiveSitesReport> {
  const { windowStart, currentMonthStart } = reportWindow(monthsBack);
  const evaluatedMonths = monthsInWindow(monthsBack);
  const filters: Record<string, unknown>[] = [
    { time: { $gte: windowStart, $lt: currentMonthStart } },
  ];
  // aggregate() doesn't cast pipeline stages, so a bare hex string would
  // never match the ObjectId `organization` field.
  if (organizationId) {
    filters.push({ organization: new Types.ObjectId(organizationId) });
  }

  // Every (site, month) with at least one action is returned — NOT just
  // ones clearing the active threshold — since a month a site had some
  // activity in but didn't qualify as Active is Inactive, distinct from a
  // month with zero activity at all (which has no row here; see
  // monthsInWindow/evaluatedMonths for synthesizing that blank state).
  // Stage 1 dedupes to one doc per (site, month, day), keeping that day's
  // latest action time; stage 2 counts days per (site, month) and carries
  // the latest action time forward for the isActiveMonth check below.
  const pipeline: PipelineStage[] = [
    { $match: { $and: filters } },
    {
      $group: {
        _id: {
          site: '$site',
          month: { $dateToString: { format: '%Y-%m', date: '$time' } },
          day: { $dateToString: { format: '%Y-%m-%d', date: '$time' } },
        },
        dayLastActionTime: { $max: '$time' },
      },
    },
    {
      $group: {
        _id: { site: '$_id.site', month: '$_id.month' },
        activeDays: { $sum: 1 },
        lastActionTime: { $max: '$dayLastActionTime' },
      },
    },
  ];

  const rawRows = (await employeeDatabaseModel('Action')
    .aggregate(pipeline, { allowDiskUse: true })
    .exec()) as {
    _id: { site: unknown; month: string };
    activeDays: number;
    lastActionTime: Date;
  }[];

  const sites = await siteLookup(
    objectIdsOf(rawRows.map((row) => row._id.site)),
  );
  const orgIds = objectIdsOf(
    [...sites.values()].flatMap((site) =>
      site.organizationId ? [site.organizationId] : [],
    ),
  );
  const organisationNames = await organisationNameLookup(orgIds);

  const rows = rawRows.flatMap((row) => {
    const siteId = idString(row._id.site as Types.ObjectId | string);
    const site = siteId ? sites.get(siteId) : undefined;
    if (!siteId || !site || !site.organizationId) return [];
    return [
      {
        organizationId: site.organizationId,
        organizationName:
          organisationNames.get(site.organizationId) ?? 'Unnamed organisation',
        siteId,
        siteName: site.name,
        month: row._id.month,
        activeDays: row.activeDays,
        status: (isActiveMonth(
          row.activeDays,
          row.lastActionTime,
          row._id.month,
          activeDaysThreshold,
          finalCutoff,
        )
          ? 'active'
          : 'inactive') as SiteMonthStatus,
      },
    ];
  });

  rows.sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.organizationName.localeCompare(b.organizationName) ||
      a.siteName.localeCompare(b.siteName),
  );

  return { rows, evaluatedMonths };
});
