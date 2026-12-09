'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/utils';
import { routes } from '@/lib/routes';
import type { OrgWorkerRow, PeopleType } from '@/domain/workers';

const filterTriggerClass =
  'h-7 border bg-muted/30 px-3 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 transition-all focus:ring-0 focus:outline-hidden [&>svg]:ml-1.5 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:opacity-50';

export function OrgWorkerTable({
  orgId,
  workers,
  employers,
  statusCounts,
  total,
  typeCounts,
  type,
  query,
  status,
  employerId,
}: {
  orgId: string;
  /** The current page, rendered on the server from the URL cursor. */
  workers: OrgWorkerRow[];
  employers: { id: string; name: string; count: number }[];
  statusCounts: { active: number; inactive: number };
  total: number;
  typeCounts: Record<PeopleType, number>;
  type: PeopleType;
  query: string;
  status: string;
  employerId: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(query);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function navigate(next: {
    query?: string;
    status?: string;
    employerId?: string;
    type?: PeopleType;
  }) {
    const params = new URLSearchParams();
    const nextQuery = next.query ?? query;
    const nextStatus = next.status ?? status;
    const nextEmployerId = next.employerId ?? employerId;
    const nextType = next.type ?? type;
    if (nextQuery) params.set('q', nextQuery);
    if (nextStatus !== 'all') params.set('status', nextStatus);
    if (nextEmployerId !== 'all') params.set('employerId', nextEmployerId);
    if (nextType !== 'all') params.set('type', nextType);
    router.push(`?${params.toString()}`, { scroll: false });
  }

  function onSearchChange(value: string) {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => navigate({ query: value }), 350);
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-md shadow-xs">
        <Input
          placeholder="Search workers..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="max-w-md bg-white border-slate-300 focus-visible:ring-1 focus-visible:ring-blue-500"
        />

        <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
          {/* Only orgs that have visitors get the Type filter. */}
          {typeCounts.visitors > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Type
              </span>
              <Select
                value={type}
                onValueChange={(value) =>
                  navigate({ type: value as PeopleType })
                }
              >
                <SelectTrigger className={filterTriggerClass}>
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent align="end" className="rounded-xl text-xs">
                  <SelectItem value="all">All ({typeCounts.all})</SelectItem>
                  <SelectItem value="workers">
                    Workers ({typeCounts.workers})
                  </SelectItem>
                  <SelectItem value="visitors">
                    Visitors ({typeCounts.visitors})
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Employer
            </span>
            <Select
              value={employerId}
              onValueChange={(value) => navigate({ employerId: value })}
            >
              <SelectTrigger className={filterTriggerClass}>
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent align="end" className="rounded-xl text-xs">
                <SelectItem value="all">All ({total})</SelectItem>
                {employers.map((employer) => (
                  <SelectItem key={employer.id} value={employer.id}>
                    {employer.name} ({employer.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Status
            </span>
            <Select
              value={status}
              onValueChange={(value) => navigate({ status: value })}
            >
              <SelectTrigger className={filterTriggerClass}>
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent align="end" className="rounded-xl text-xs">
                <SelectItem value="all">All ({total})</SelectItem>
                <SelectItem value="active">
                  Active ({statusCounts.active})
                </SelectItem>
                <SelectItem value="inactive">
                  Inactive ({statusCounts.inactive})
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="font-semibold text-xs uppercase">
                Name
              </TableHead>
              <TableHead className="font-semibold text-xs uppercase">
                Employer
              </TableHead>
              <TableHead className="font-semibold text-xs uppercase">
                Job Role
              </TableHead>
              <TableHead className="font-semibold text-xs uppercase">
                Status
              </TableHead>
              <TableHead className="font-semibold text-xs uppercase">
                Created
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {workers.map((worker) => (
              <TableRow key={worker.id}>
                <TableCell className="font-medium">
                  {worker.visitor ? (
                    <span className="flex items-center gap-2 text-slate-900">
                      {worker.fullName}
                      <Badge
                        variant="outline"
                        className="border-transparent bg-slate-100 text-slate-600"
                      >
                        Visitor
                      </Badge>
                    </span>
                  ) : (
                    <Link
                      href={routes.worker(orgId, worker.id)}
                      className="text-slate-900 hover:text-blue-600 hover:underline transition-colors font-medium"
                    >
                      {worker.fullName}
                    </Link>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {worker.employer}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {worker.jobTitle}
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={
                      worker.active
                        ? 'border-transparent bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                        : 'border-transparent bg-rose-100 text-rose-800 hover:bg-rose-100'
                    }
                  >
                    {worker.active ? 'active' : 'inactive'}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDateTime(worker.createdAt)}
                </TableCell>
              </TableRow>
            ))}
            {!workers.length && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center py-6 text-muted-foreground"
                >
                  No workers matching your search.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
