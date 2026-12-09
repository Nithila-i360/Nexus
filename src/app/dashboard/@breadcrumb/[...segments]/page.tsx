import {
  Breadcrumbs,
  type BreadcrumbPath,
} from '@/components/dashboard/breadcrumbs';
import { DashboardBreadcrumb } from '@/components/dashboard/breadcrumb';
import { isObjectId } from '@/domain/database/ids';

/** Static dashboard routes, keyed by their path under /dashboard. */
const STATIC: Record<string, string> = {
  organisations: 'Organisations',
  'reports/active-sites': 'Active Sites Report',
};

/**
 * Catch-all so this slot matches every dashboard URL and re-renders on
 * every navigation — a slot with no match keeps its previous content on
 * soft navigation, which would leave stale crumbs behind.
 *
 * Slot matching is independent of `children`, so the URL arrives as raw
 * segments and is read positionally:
 *   [orgId] · [orgId, siteId(, gateId(, deviceId))]
 *   [orgId, siteId, gateId, deviceId, 'sync']
 *   [orgId, 'workers'(, workerId)] · [orgId, 'devices', deviceId]
 * Anything else renders nothing here.
 */
function parse(segments: string[]): BreadcrumbPath | null {
  const [orgId, second, third, fourth, fifth, ...rest] = segments;
  if (!isObjectId(orgId) || rest.length) return null;
  if (fifth !== undefined) {
    return fifth === 'sync' &&
      isObjectId(second) &&
      isObjectId(third) &&
      isObjectId(fourth)
      ? {
          orgId,
          siteId: second,
          gateId: third,
          deviceId: fourth,
          syncReport: true,
        }
      : null;
  }
  if (second === undefined) return { orgId };
  if (second === 'workers' && fourth === undefined) {
    if (third === undefined) return { orgId, workers: true };
    return isObjectId(third) ? { orgId, workers: true, workerId: third } : null;
  }
  if (second === 'devices')
    return isObjectId(third) && fourth === undefined
      ? { orgId, deviceId: third }
      : null;
  if (!isObjectId(second)) return null;
  if (third === undefined) return { orgId, siteId: second };
  if (!isObjectId(third)) return null;
  if (fourth === undefined) return { orgId, siteId: second, gateId: third };
  return isObjectId(fourth)
    ? { orgId, siteId: second, gateId: third, deviceId: fourth }
    : null;
}

export default async function BreadcrumbSlot({
  params,
}: {
  params: Promise<{ segments: string[] }>;
}) {
  const { segments } = await params;
  const label = STATIC[segments.join('/')];
  if (label) return <DashboardBreadcrumb items={[{ label }]} />;
  const path = parse(segments);
  return path ? <Breadcrumbs {...path} /> : null;
}
