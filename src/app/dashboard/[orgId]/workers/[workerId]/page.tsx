import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  IdCard,
  PhoneCall,
  Tag,
  Activity,
  ShieldCheck,
  ListChecks,
  User,
  History,
} from 'lucide-react';
import { WorkerAssignmentsTable } from '@/components/dashboard/worker-assignments-table';
import { WorkerGroups } from '@/components/dashboard/worker-groups';
import {
  WorkerAccessKeys,
  WorkerAccessKeysSkeleton,
} from '@/components/dashboard/worker-access-keys';
import {
  WorkerSourceBadge,
  WorkerSourceBadgeSkeleton,
} from '@/components/dashboard/worker-source-badge';
import { WorkerSyncSection } from '@/components/dashboard/worker-sync/worker-sync-section';
import { formatDateTime } from '@/lib/utils';
import { workerSource } from '@/domain/worker-source';
import { getWorkerActionTotals } from '@/domain/actions';
import { getOrganisation } from '@/domain/organisations';
import {
  findTpcWorkerByIgId,
  getUserStateBounds,
  getWorker,
  listAssignments,
  listAssignmentsPage,
  WORKER_TYPE,
} from '@/domain/workers';
import type { UserStateDoc } from '@/domain/database/models/employee';
import {
  EmptyState,
  FieldGrid,
  IdChip,
  PanelTitle,
} from '@/components/dashboard/info-panel';

import { ActionsRangeProvider } from '@/components/dashboard/actions/composites/actions-range-provider';
import { WorkerActionsSection } from '@/components/dashboard/actions/worker-profile/composites/worker-actions-section';

/** `userObj` is an embedded snapshot whose shape varies across rows. */
type UserSnapshot = {
  fullName?: string;
  status?: string;
  parentStatus?: boolean;
  local?: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

/** Mixed arrays on the user doc: keep only the string entries. */
const strings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

const yesNo = (value: boolean | undefined) => (value ? 'Yes' : 'No');

/** One earliest/latest `userstates` summary card. */
function UserStateCard({
  title,
  state,
}: {
  title: string;
  state: UserStateDoc | null;
}) {
  const snapshot = (state?.userObj ?? null) as UserSnapshot | null;
  const active = snapshot?.status?.toUpperCase() === 'ACTIVE';
  return (
    <Card className="gap-0 border p-0 shadow-sm">
      <div className="border-b bg-muted/20 px-4 py-3">
        <PanelTitle
          icon={History}
          aside={
            state?.top ? (
              <Badge
                variant="outline"
                className="border-transparent bg-sky-100 text-sky-800"
              >
                Top
              </Badge>
            ) : null
          }
        >
          {title}
        </PanelTitle>
      </div>
      <div className="space-y-4 p-4">
        {!state ? (
          <EmptyState icon={History}>No state recorded.</EmptyState>
        ) : (
          <>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-base font-semibold">{state.action}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(state.createdAt)}
                </span>
              </div>
              {state.parent ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Parent</span>
                  <IdChip value={state.parent.toString()} label="parent id" />
                </div>
              ) : null}
            </div>
            {snapshot && (
              <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                <PanelTitle
                  icon={User}
                  aside={
                    snapshot.status ? (
                      <Badge
                        variant="outline"
                        className={
                          active
                            ? 'border-transparent bg-emerald-100 text-emerald-800'
                            : 'border-transparent bg-rose-100 text-rose-800'
                        }
                      >
                        {snapshot.status.toLowerCase()}
                      </Badge>
                    ) : null
                  }
                >
                  {snapshot.fullName ?? 'Unnamed worker'}
                </PanelTitle>
                <FieldGrid
                  fields={[
                    ['Parent status', yesNo(snapshot.parentStatus)],
                    ['Local', yesNo(snapshot.local)],
                    ['Created', formatDateTime(snapshot.createdAt)],
                    ['Updated', formatDateTime(snapshot.updatedAt)],
                  ]}
                />
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

export default async function WorkerProfilePage({
  params,
}: PageProps<'/dashboard/[orgId]/workers/[workerId]'>) {
  const { orgId, workerId } = await params;
  const [organisation, worker, assignments, assignmentsPage, userStates, tpc] =
    await Promise.all([
      getOrganisation(orgId),
      getWorker(orgId, workerId),
      listAssignments(orgId, workerId),
      listAssignmentsPage(orgId, workerId, null),
      getUserStateBounds(orgId, workerId),
      // Same cached lookup as the source badge: every worker, not only SYNC_HT.
      findTpcWorkerByIgId(orgId, workerId),
    ]);
  // Visitors are out of scope in Nexus: a VISITOR id is treated as not found.
  if (!organisation || !worker || worker.type !== WORKER_TYPE) notFound();

  // Actions stay on the legacy layer for now (docs/ai/backlog.md).
  const initialActionTotals = await getWorkerActionTotals(workerId, 'allTime');
  const status =
    worker.status.toUpperCase() === 'ACTIVE' ? 'active' : 'inactive';
  const contact = (worker.contact ?? {}) as {
    email?: unknown;
    phone?: unknown;
  };
  const roles = strings(worker.roles);
  const projectOptions = assignments.map(
    ({ assignment, employer, jobRole }) => ({
      id: assignment._id.toString(),
      name: `${employer?.name ?? 'Unknown employer'} — ${
        jobRole !== '—' ? jobRole : (assignment.role ?? '—')
      }`,
    }),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Avatar className="h-14 w-14 bg-slate-500 text-white font-semibold">
          <AvatarFallback className="bg-slate-400 text-slate-100">
            <User className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            {worker.fullName}
          </h1>
          <Suspense fallback={<WorkerSourceBadgeSkeleton />}>
            <WorkerSourceBadge orgId={orgId} workerId={workerId} />
          </Suspense>
          <Badge
            variant="outline"
            className="bg-emerald-100 text-emerald-800 border-none px-2.5 py-0.5 text-xs font-medium rounded-full"
          >
            {status}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="shadow-xs border-slate-200 bg-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Employer
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-base font-semibold text-slate-900">
              {assignments[0]?.employer?.name ?? '—'}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs border-slate-200 bg-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Org
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-base font-semibold text-slate-900">
              {organisation.name}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs border-slate-200 bg-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Created
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-base font-semibold text-slate-900">
              {formatDateTime(worker.createdAt)}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs border-slate-200 bg-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Last Updated
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-base font-semibold text-slate-900">
              {formatDateTime(worker.updatedAt)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-xs border-slate-200 bg-white">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-slate-800">
            Details
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center gap-2">
            <Tag className="size-4 text-slate-400" />
            <span>
              Type:{' '}
              <strong className="font-normal text-slate-800">
                {worker.type || '—'}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <IdCard className="size-4 text-slate-400" />
            <span>
              Employee ID:{' '}
              <strong className="font-normal text-slate-800">
                {worker.employeeID || '—'}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-slate-400" />
            <span>
              Status:{' '}
              <strong className="font-normal text-slate-800">{status}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-slate-400" />
            <span>
              Parent status:{' '}
              <strong className="font-normal text-slate-800">
                {worker.parentStatus ? 'Yes' : 'No'}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ListChecks className="size-4 text-slate-400" />
            <span>
              Roles:{' '}
              <strong className="font-normal text-slate-800">
                {roles.length ? roles.join(', ') : '—'}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PhoneCall className="size-4 text-slate-400" />
            <span>
              Contact:{' '}
              <strong className="font-normal text-slate-800">
                {[...strings(contact.email), ...strings(contact.phone)].join(
                  ', ',
                ) || '—'}
              </strong>
            </span>
          </div>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 font-heading text-lg font-semibold">Groups</h2>
        <WorkerGroups workerId={workerId} />
      </div>

      <WorkerSyncSection
        orgId={orgId}
        workerId={workerId}
        source={workerSource(worker, tpc)}
      />

      <div>
        <h2 className="mb-3 font-heading text-lg font-semibold">Access keys</h2>
        <Suspense fallback={<WorkerAccessKeysSkeleton />}>
          <WorkerAccessKeys orgId={orgId} workerId={workerId} />
        </Suspense>
      </div>

      <div>
        <h2 className="mb-3 font-heading text-lg font-semibold">Projects</h2>
        <WorkerAssignmentsTable
          orgId={orgId}
          workerId={workerId}
          workerName={worker.fullName}
          initialPage={assignmentsPage}
        />
      </div>

      <div>
        <h2 className="mb-3 font-heading text-lg font-semibold">
          State History
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <UserStateCard
            title="Latest Recorded State"
            state={userStates.latest}
          />
          <UserStateCard
            title="Earliest Recorded State"
            state={userStates.earliest}
          />
        </div>
      </div>

      <div>
        <ActionsRangeProvider defaultRange="allTime">
          <WorkerActionsSection
            organizationId={orgId}
            workerId={workerId}
            workerName={worker.fullName}
            initialTotals={initialActionTotals}
            projectOptions={projectOptions}
          />
        </ActionsRangeProvider>
      </div>
    </div>
  );
}
