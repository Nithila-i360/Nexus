import { notFound, redirect } from 'next/navigation';
import { OrgWorkerTable } from '@/components/dashboard/org-worker-table';
import { Pager } from '@/components/dashboard/pager';
import { getOrganisation } from '@/domain/organisations';
import { routes } from '@/lib/routes';
import {
  countWorkersByStatus,
  listEmployerFacets,
  listWorkers,
  peopleType,
} from '@/domain/workers';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';

export default async function OrgWorkersPage({
  params,
  searchParams,
}: PageProps<'/dashboard/[orgId]/workers'>) {
  const [{ orgId }, query] = await Promise.all([params, searchParams]);
  const q = param(query.q);
  const status = param(query.status) || 'all';
  const employerId = param(query.employerId) || 'all';
  const type = peopleType(param(query.type));

  const [organisation, workers, employers, counts] = await Promise.all([
    getOrganisation(orgId),
    listWorkers(
      orgId,
      param(query.cursor),
      q,
      status,
      employerId === 'all' ? '' : employerId,
      type,
    ),
    listEmployerFacets(orgId),
    countWorkersByStatus(orgId),
  ]);
  if (!organisation || !workers) notFound();
  // No visitors means no Type filter; drop a stale `?type=` instead of
  // filtering by a control that isn't shown.
  if (!counts.visitors.total && type !== 'all') {
    const rest = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
      if (key !== 'type' && key !== 'cursor' && typeof value === 'string')
        rest.set(key, value);
    const search = rest.toString();
    redirect(`${routes.orgWorkers(orgId)}${search ? `?${search}` : ''}`);
  }

  return (
    <div className="space-y-6">
      <OrgWorkerTable
        orgId={orgId}
        workers={workers.items}
        employers={employers}
        statusCounts={counts[type]}
        total={counts[type].total}
        typeCounts={{
          all: counts.all.total,
          workers: counts.workers.total,
          visitors: counts.visitors.total,
        }}
        type={type}
        query={q}
        status={status}
        employerId={employerId}
      />
      <Pager
        param="cursor"
        next={workers.next}
        prev={workers.prev}
        searchParams={query}
      />
    </div>
  );
}
