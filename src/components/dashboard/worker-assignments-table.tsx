'use client';

import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime } from '@/lib/utils';
import { routes } from '@/lib/routes';
import { useCursorList } from '@/hooks/use-cursor-list';
import type { Page } from '@/lib/pagination/page';
import type { WorkerAssignmentRow } from '@/domain/workers';
import { fetchWorkerAssignmentsPage } from '@/actions/worker-lists';
import { LoadMore } from './load-more';

/** A worker's assignments (Projects), newest first, 10 at a time with Load more. */
export function WorkerAssignmentsTable({
  orgId,
  workerId,
  workerName,
  initialPage,
}: {
  orgId: string;
  workerId: string;
  workerName: string;
  initialPage: Page<WorkerAssignmentRow>;
}) {
  const {
    items: assignments,
    hasMore,
    pending,
    error,
    loadMore,
  } = useCursorList({
    queryKey: ['worker-assignments', orgId, workerId],
    fetchPage: (cursor) => fetchWorkerAssignmentsPage(orgId, workerId, cursor),
    getKey: (assignment) => assignment.id,
    initialPage,
  });
  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="font-semibold text-xs uppercase">
              Site
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              Kind
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              Role
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              Job Role
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              User
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              Employer
            </TableHead>
            <TableHead className="font-semibold text-xs uppercase">
              Created
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assignments.map((assignment) => (
            <TableRow key={assignment.id}>
              <TableCell className="font-medium">
                {assignment.site ? (
                  <Link
                    href={routes.site(orgId, assignment.site.id)}
                    className="text-slate-900 hover:text-blue-600 hover:underline transition-colors font-medium"
                  >
                    {assignment.site.name}
                  </Link>
                ) : (
                  '—'
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {assignment.kind}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {assignment.role || '—'}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {assignment.jobRole}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {workerName}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {assignment.employer ?? '—'}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatDateTime(assignment.createdAt)}
              </TableCell>
            </TableRow>
          ))}
          {!assignments.length && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="text-center py-6 text-muted-foreground"
              >
                No projects assigned to this worker.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <LoadMore
        hasMore={hasMore}
        pending={pending}
        error={error}
        loadMore={loadMore}
      />
    </div>
  );
}
