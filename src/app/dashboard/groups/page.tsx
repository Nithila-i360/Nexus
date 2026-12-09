import { ShieldCheck } from 'lucide-react';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { GroupFilters } from '@/components/dashboard/group-filters';
import { GroupTable } from '@/components/dashboard/group-tables';
import { Pager } from '@/components/dashboard/pager';
import { groupOrganisationFacets, listGroupsPage } from '@/domain/groups';
import { routes } from '@/lib/routes';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';

export default async function GroupsPage({
  searchParams,
}: PageProps<'/dashboard/groups'>) {
  const query = await searchParams;
  const org = param(query.org) || 'all';
  const q = param(query.q);

  const [facets, groups] = await Promise.all([
    groupOrganisationFacets(),
    listGroupsPage(org, param(query.cursor), q),
  ]);

  return (
    <div className="space-y-6">
      <PageTitle
        icon={ShieldCheck}
        title="Access groups"
        description="Every ACL group, with the organisation that owns it."
      />
      <GroupFilters
        orgs={facets}
        org={org}
        query={q}
        resetHref={routes.groups()}
      />
      <GroupTable items={groups.items} />
      <Pager
        param="cursor"
        next={groups.next}
        prev={groups.prev}
        searchParams={query}
      />
    </div>
  );
}
