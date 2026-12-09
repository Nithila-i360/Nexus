import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { GroupFilters } from '@/components/dashboard/group-filters';
import { GroupTable } from '@/components/dashboard/group-tables';
import { Pager } from '@/components/dashboard/pager';
import { getOrganisation } from '@/domain/organisations';
import { listGroupsPage } from '@/domain/groups';
import { routes } from '@/lib/routes';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';

export default async function OrgGroupsPage({
  params,
  searchParams,
}: PageProps<'/dashboard/[orgId]/groups'>) {
  const [{ orgId }, query] = await Promise.all([params, searchParams]);
  const org = await getOrganisation(orgId);
  if (!org) notFound();

  const q = param(query.q);
  const groups = await listGroupsPage(orgId, param(query.cursor), q);

  return (
    <div className="space-y-6">
      <PageTitle
        icon={ShieldCheck}
        title={org.name}
        description="Access groups owned by this organisation."
      />
      <GroupFilters
        org={orgId}
        query={q}
        resetHref={routes.orgGroups(orgId)}
        showOrganisation={false}
      />
      <GroupTable items={groups.items} showOrganisation={false} />
      <Pager
        param="cursor"
        next={groups.next}
        prev={groups.prev}
        searchParams={query}
      />
    </div>
  );
}
