import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { routes } from '@/lib/routes';
import { formatDateTime } from '@/lib/utils';
import type { GroupMemberRow, GroupRow } from '@/domain/groups';

function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: React.ReactNode;
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={columns}
        className="py-10 text-center text-muted-foreground"
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span>—</span>;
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

/** ACL groups, one row each. Presentational: pages pass the already-read rows. */
export function GroupTable({
  items,
  showOrganisation = true,
}: {
  items: GroupRow[];
  showOrganisation?: boolean;
}) {
  const columns = showOrganisation ? 6 : 5;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Group</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Include</TableHead>
          <TableHead>Key</TableHead>
          {showOrganisation && <TableHead>Organisation</TableHead>}
          <TableHead className="text-right">Members</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell>
              <Link
                className="font-semibold hover:underline"
                href={routes.group(item.organizationId, item.id)}
              >
                {item.name}
              </Link>
            </TableCell>
            <TableCell>
              <Badge variant="secondary">{item.kind}</Badge>
            </TableCell>
            <TableCell>{item.include || '—'}</TableCell>
            <TableCell className="font-mono text-xs">{item.key ?? '—'}</TableCell>
            {showOrganisation && (
              <TableCell>
                <Link
                  className="hover:underline"
                  href={routes.orgGroups(item.organizationId)}
                >
                  {item.organizationName}
                </Link>
              </TableCell>
            )}
            <TableCell className="text-right tabular-nums">
              {item.memberCount}
            </TableCell>
          </TableRow>
        ))}
        {!items.length && (
          <EmptyRow columns={columns}>No groups found.</EmptyRow>
        )}
      </TableBody>
    </Table>
  );
}

/** One group's memberships (staff or job-role), joined to the worker record. */
export function GroupMembersTable({
  items,
  orgId,
}: {
  items: GroupMemberRow[];
  orgId: string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Worker</TableHead>
          <TableHead>Employee ID</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Added</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="font-medium">
              {item.userId ? (
                <Link
                  className="hover:underline"
                  href={routes.worker(orgId, item.userId)}
                >
                  {item.fullName}
                </Link>
              ) : (
                item.fullName
              )}
            </TableCell>
            <TableCell>{item.employeeID ?? '—'}</TableCell>
            <TableCell>
              <StatusBadge status={item.status} />
            </TableCell>
            <TableCell>
              <Badge variant="secondary">{item.kind}</Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDateTime(item.createdAt)}
            </TableCell>
          </TableRow>
        ))}
        {!items.length && (
          <EmptyRow columns={5}>No memberships of this kind.</EmptyRow>
        )}
      </TableBody>
    </Table>
  );
}
