import type {
  SiteMonthStatus,
  SiteMonthStatusRow,
} from '@/domain/active-sites-report';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** 'YYYY-MM' stays the canonical key everywhere (sorting, matching cells to
 *  columns) — this is a display-only formatter, e.g. '2026-07' -> 'Jul 2026'. */
export function formatMonth(month: string): string {
  const [year, monthNum] = month.split('-').map(Number);
  return `${MONTH_NAMES[monthNum - 1]} ${year}`;
}

/**
 * Formats a `generatedAt` ISO timestamp for display. Locale and time zone
 * are pinned explicitly (not left to the runtime default) so this always
 * renders identically wherever it runs — Next.js pre-renders this page on
 * the server, then hydrates the same markup in the browser; the server's
 * default locale/time zone and the browser's are generally different, and
 * `toLocaleString()` with no arguments silently picks up whichever
 * environment happens to be running it, which is exactly what produces a
 * hydration mismatch (confirmed: this crashed with server "17/09/2026,
 * 08:28:40" vs client "9/17/2026, 8:28:40 AM" before this fix).
 */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

/** One site's status per evaluated month, in the same order as the grid's
 *  `months` list. `null` means the site had zero actions that month (no
 *  data at all) — distinct from 'inactive' (had activity, didn't qualify). */
export interface SiteMonthGridRow {
  siteId: string;
  siteName: string;
  cells: (SiteMonthStatus | null)[];
}

/** One organization's full site x month status grid — every site that had
 *  any activity in the window gets a row, and every evaluated month gets a
 *  column, whether or not that org/site was ever Active. */
export interface OrganizationGrid {
  organizationId: string;
  organizationName: string;
  months: string[];
  sites: SiteMonthGridRow[];
}

/**
 * Builds the organization -> site x month status grid the report displays
 * and exports: every site with at least one row (any status) becomes a
 * row, every month in `months` becomes a column, and gaps (a month a site
 * had zero actions in) are filled with `null` rather than omitted, so the
 * blank/Inactive/Active distinction survives into a fixed-shape grid. Pure
 * and dependency-free (no `server-only`) — this module is imported by a
 * `'use client'` component (active-sites-report-client.tsx), so it must
 * stay free of any server-only import, unlike domain/active-sites-report.ts.
 */
export function buildOrganizationGrids(
  rows: SiteMonthStatusRow[],
  months: string[],
): OrganizationGrid[] {
  const orgs = new Map<
    string,
    {
      organizationName: string;
      sites: Map<
        string,
        { siteName: string; statusByMonth: Map<string, SiteMonthStatus> }
      >;
    }
  >();
  for (const row of rows) {
    let org = orgs.get(row.organizationId);
    if (!org) {
      org = { organizationName: row.organizationName, sites: new Map() };
      orgs.set(row.organizationId, org);
    }
    let site = org.sites.get(row.siteId);
    if (!site) {
      site = { siteName: row.siteName, statusByMonth: new Map() };
      org.sites.set(row.siteId, site);
    }
    site.statusByMonth.set(row.month, row.status);
  }
  return [...orgs.entries()]
    .map(([organizationId, org]) => ({
      organizationId,
      organizationName: org.organizationName,
      months,
      sites: [...org.sites.entries()]
        .map(([siteId, site]) => ({
          siteId,
          siteName: site.siteName,
          cells: months.map((month) => site.statusByMonth.get(month) ?? null),
        }))
        .sort((a, b) => a.siteName.localeCompare(b.siteName)),
    }))
    .sort((a, b) => a.organizationName.localeCompare(b.organizationName));
}
