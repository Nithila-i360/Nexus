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
import type {
  GateDoc,
  GroupDoc,
  OrganisationDoc,
  SiteDoc,
} from '@/domain/database/models/core';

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

export function OrganisationList({ items }: { items: OrganisationDoc[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Organisation</TableHead>
          <TableHead>Ticker</TableHead>
          <TableHead>Tenant</TableHead>
          <TableHead>Updated</TableHead>
          <TableHead>Worker List</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const id = item._id.toString();
          return (
            <TableRow key={id}>
              <TableCell>
                <Link
                  className="font-semibold hover:underline"
                  href={routes.org(id)}
                >
                  {item.name}
                </Link>
              </TableCell>
              <TableCell>{item.ticker}</TableCell>
              <TableCell>{item.tenant ?? '—'}</TableCell>
              <TableCell>{formatDateTime(item.updatedAt)}</TableCell>
              <TableCell>
                <Link className="hover:underline" href={routes.orgWorkers(id)}>
                  View worker list
                </Link>
              </TableCell>
            </TableRow>
          );
        })}
        {!items.length && (
          <EmptyRow columns={5}>No organisations found.</EmptyRow>
        )}
      </TableBody>
    </Table>
  );
}

export function SiteList({
  items,
  orgId,
}: {
  items: SiteDoc[];
  orgId: string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Site</TableHead>
          <TableHead>Timezone</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item._id.toString()}>
            <TableCell>
              <Link
                className="font-semibold hover:underline"
                href={routes.site(orgId, item._id.toString())}
              >
                {item.name}
              </Link>
            </TableCell>
            <TableCell>{item.timezone || '—'}</TableCell>
            <TableCell>
              <Badge variant={item.status ? 'default' : 'secondary'}>
                {item.status ? 'Enabled' : 'Disabled'}
              </Badge>
            </TableCell>
            <TableCell>{formatDateTime(item.updatedAt)}</TableCell>
          </TableRow>
        ))}
        {!items.length && <EmptyRow columns={4}>No sites.</EmptyRow>}
      </TableBody>
    </Table>
  );
}

export function GroupList({ items }: { items: GroupDoc[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Group</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Include</TableHead>
          <TableHead>Key</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item._id.toString()}>
            <TableCell className="font-semibold">{item.name}</TableCell>
            <TableCell>{item.kind}</TableCell>
            <TableCell>{item.include || '—'}</TableCell>
            <TableCell>{item.key ?? '—'}</TableCell>
          </TableRow>
        ))}
        {!items.length && <EmptyRow columns={4}>No groups.</EmptyRow>}
      </TableBody>
    </Table>
  );
}

export function GateList({
  items,
  orgId,
  siteId,
}: {
  items: GateDoc[];
  orgId: string;
  siteId: string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Gate</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Integrated</TableHead>
          <TableHead>Parent</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item._id.toString()}>
            <TableCell>
              <Link
                className="font-semibold hover:underline"
                href={routes.gate(orgId, siteId, item._id.toString())}
              >
                {item.name}
              </Link>
            </TableCell>
            <TableCell>{item.status ? 'Enabled' : 'Disabled'}</TableCell>
            <TableCell>{item.integration ? 'Yes' : 'No'}</TableCell>
            <TableCell>{item.parentStatus ? 'Active' : 'Inactive'}</TableCell>
          </TableRow>
        ))}
        {!items.length && <EmptyRow columns={4}>No gates.</EmptyRow>}
      </TableBody>
    </Table>
  );
}
