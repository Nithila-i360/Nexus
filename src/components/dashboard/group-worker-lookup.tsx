'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Search, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  fetchWorkerGroupsForLookup,
  searchWorkersForGroupLookup,
} from '@/actions/group-lookup';
import type {
  GroupOrganisationFacet,
  GroupWorkerOption,
  WorkerGroupRow,
} from '@/domain/groups';
import { routes } from '@/lib/routes';

const selectClass =
  'h-9 rounded-3xl border border-transparent bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30';

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function StatusBadge({ status }: { status: string }) {
  const active = status.toUpperCase() === 'ACTIVE';
  return (
    <Badge
      variant="outline"
      className={
        active
          ? 'border-transparent bg-emerald-100 text-emerald-800'
          : 'border-transparent bg-rose-100 text-rose-800'
      }
    >
      {status.toLowerCase()}
    </Badge>
  );
}

function WorkerGroupsResult({ groups }: { groups: WorkerGroupRow[] }) {
  if (!groups.length)
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        This worker has no group memberships.
      </p>
    );

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Group</TableHead>
          <TableHead>Group kind</TableHead>
          <TableHead>Membership kind</TableHead>
          <TableHead>Include</TableHead>
          <TableHead>Key</TableHead>
          <TableHead>Organisation</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((group) => (
          <TableRow key={group.id}>
            <TableCell>
              <Link
                className="font-semibold hover:underline"
                href={routes.group(group.organizationId, group.id)}
              >
                {group.name}
              </Link>
            </TableCell>
            <TableCell>
              <Badge variant="secondary">{group.kind}</Badge>
            </TableCell>
            <TableCell>
              {group.membershipKinds.length ? (
                <span className="flex flex-wrap gap-1">
                  {group.membershipKinds.map((kind) => (
                    <Badge key={kind} variant="outline">
                      {kind}
                    </Badge>
                  ))}
                </span>
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell>{group.include || '—'}</TableCell>
            <TableCell className="font-mono text-xs">
              {group.key ?? '—'}
            </TableCell>
            <TableCell>{group.organizationName}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * "Find groups by worker": pick an org (or all), search by name / employee ID
 * / worker id, then pick a worker to see their group memberships (all kinds).
 */
export function GroupWorkerLookup({
  orgs,
  defaultOrg,
}: {
  orgs: GroupOrganisationFacet[];
  defaultOrg: string;
}) {
  const [org, setOrg] = useState(defaultOrg);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<GroupWorkerOption | null>(null);

  const groups = useMutation({
    mutationFn: (workerId: string) => fetchWorkerGroupsForLookup(workerId),
  });
  const search = useMutation({
    mutationFn: () => searchWorkersForGroupLookup(org, query),
    onSuccess: () => {
      setSelected(null);
      groups.reset();
    },
  });

  const choose = (worker: GroupWorkerOption) => {
    setSelected(worker);
    groups.mutate(worker.id);
  };

  return (
    <Card className="shadow-xs border-slate-200 bg-white">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <Users className="size-4 text-slate-400" />
          Find groups by worker
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Search a worker by name, employee ID or id, then pick them to see
          their group memberships.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(event) => {
          event.preventDefault();
          if (query.trim()) search.mutate();
        }} className="flex flex-wrap items-center gap-2">
          <select
            value={org}
            onChange={(event) => {
              setOrg(event.target.value);
              setSelected(null);
              search.reset();
              groups.reset();
            }}
            aria-label="Worker organisation"
            className={selectClass}
          >
            <option value="all">All organisations</option>
            {orgs.map((facet) => (
              <option key={facet.id} value={facet.id}>
                {facet.name}
              </option>
            ))}
          </select>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Worker name, employee ID or id"
            aria-label="Worker search"
            className="max-w-sm"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={search.isPending || !query.trim()}
          >
            <Search className="size-4" />
            {search.isPending ? 'Searching…' : 'Search'}
          </Button>
        </form>

        {search.isError && (
          <p className="text-sm text-destructive">
            {messageOf(search.error)}
          </p>
        )}

        {search.isSuccess && !search.data.length && (
          <p className="text-sm text-muted-foreground">
            No workers matched that search.
          </p>
        )}

        {!!search.data?.length && (
          <ul className="divide-y rounded-xl border">
            {search.data.map((worker) => (
              <li key={worker.id}>
                <button
                  type="button"
                  onClick={() => choose(worker)}
                  className={`flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-muted/40 ${
                    selected?.id === worker.id ? 'bg-muted/60' : ''
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{worker.fullName}</span>
                    <span className="text-xs text-muted-foreground">
                      {worker.employeeID ?? 'No employee ID'}
                    </span>
                    <StatusBadge status={worker.status} />
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {worker.organizationName}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">
              Groups for {selected.fullName}
            </h3>
            {groups.isPending && (
              <p className="text-sm text-muted-foreground">Loading groups…</p>
            )}
            {groups.isError && (
              <p className="text-sm text-destructive">
                {messageOf(groups.error)}
              </p>
            )}
            {groups.isSuccess && <WorkerGroupsResult groups={groups.data} />}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
