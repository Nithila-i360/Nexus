import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { routes } from '@/lib/routes';
import type { Page } from '@/lib/pagination/page';
import type { SiteWorkerRow } from '@/domain/workers';
import { Pager } from './pager';

export function SiteWorkerList({
  orgId,
  page,
  searchParams,
}: {
  orgId: string;
  /** The current page, rendered on the server from the `workers` cursor. */
  page: Page<SiteWorkerRow>;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const workers = page.items;

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Worker Name</TableHead>
            <TableHead>Employer / Contractor</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {workers.map((worker) => (
            <TableRow key={worker.id}>
              <TableCell className="font-medium">
                <Link
                  href={routes.worker(orgId, worker.id)}
                  className="hover:text-blue-600 hover:underline transition-colors"
                >
                  {worker.name}
                </Link>
              </TableCell>
              <TableCell>{worker.employer}</TableCell>
              <TableCell>
                <Badge variant={worker.active ? 'default' : 'secondary'}>
                  {worker.active ? 'active' : 'inactive'}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
          {!workers.length && (
            <TableRow>
              <TableCell
                colSpan={3}
                className="text-center py-6 text-muted-foreground"
              >
                No workers assigned to this site.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <Pager
        param="workers"
        next={page.next}
        prev={page.prev}
        searchParams={searchParams}
      />
    </div>
  );
}
