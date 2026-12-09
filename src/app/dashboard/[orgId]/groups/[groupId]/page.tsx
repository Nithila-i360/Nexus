import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { DetailCard } from '@/components/dashboard/details';
import { GroupMemberKindFilter } from '@/components/dashboard/group-filters';
import { GroupSyncCard } from '@/components/dashboard/group-sync/group-sync-card';
import { GroupMembersTable } from '@/components/dashboard/group-tables';
import { Pager } from '@/components/dashboard/pager';
import { getOrganisation } from '@/domain/organisations';
import {
  getGroupDetail,
  groupMemberKindFacets,
  listGroupMembersPage,
} from '@/domain/groups';
import { routes } from '@/lib/routes';
import { formatDateTime } from '@/lib/utils';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';

export default async function GroupDetailPage({
  params,
  searchParams,
}: PageProps<'/dashboard/[orgId]/groups/[groupId]'>) {
  const [{ orgId, groupId }, query] = await Promise.all([params, searchParams]);
  const [org, group] = await Promise.all([
    getOrganisation(orgId),
    getGroupDetail(orgId, groupId),
  ]);
  if (!org || !group) notFound();

  const memberKind = param(query.memberKind).trim() || null;
  const [kinds, members] = await Promise.all([
    groupMemberKindFacets(groupId),
    listGroupMembersPage(groupId, param(query.members), memberKind),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          className="text-sm text-muted-foreground hover:underline"
          href={routes.orgGroups(orgId)}
        >
          ← {org.name} access groups
        </Link>
      </div>

      <PageTitle
        icon={ShieldCheck}
        title={group.name}
        description={`${group.kind} · ${group.include} · ${group.organizationName}`}
      />

      <DetailCard
        title="Group details"
        items={[
          { label: 'Kind', value: group.kind },
          { label: 'Include', value: group.include },
          { label: 'Key', value: group.key },
          { label: 'Description', value: group.description },
          {
            label: 'Organisation',
            value: (
              <Link
                className="hover:underline"
                href={routes.orgGroups(group.organizationId)}
              >
                {group.organizationName}
              </Link>
            ),
          },
          { label: 'Members', value: group.memberCount },
          { label: 'Created', value: formatDateTime(group.createdAt) },
          { label: 'Updated', value: formatDateTime(group.updatedAt) },
        ]}
      />

      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">Sync</h2>
        <GroupSyncCard orgId={orgId} groupId={groupId} />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-semibold">Members</h2>
          <GroupMemberKindFilter kind={memberKind} kinds={kinds} />
        </div>
        <GroupMembersTable items={members.items} orgId={orgId} />
        <Pager
          param="members"
          next={members.next}
          prev={members.prev}
          searchParams={query}
        />
      </section>
    </div>
  );
}
