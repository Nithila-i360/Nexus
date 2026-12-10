import Link from 'next/link';
import { Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/dashboard/info-panel';
import { listGroupsForWorker } from '@/domain/groups';
import { routes } from '@/lib/routes';

/**
 * A worker's ACL group memberships, every `usergroups.kind` included (USER,
 * VISITOR, … as stored). Read-only: membership is managed in the core system,
 * not here.
 */
export async function WorkerGroups({ workerId }: { workerId: string }) {
  const groups = await listGroupsForWorker(workerId);

  return (
    <Card className="shadow-xs border-slate-200 bg-white">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base font-semibold text-slate-800">
          <span>Group memberships</span>
          <Badge variant="secondary">{groups.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {groups.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Group</TableHead>
                <TableHead>Group kind</TableHead>
                <TableHead>Membership kind</TableHead>
                <TableHead>Include</TableHead>
                <TableHead>Key</TableHead>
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState icon={Users}>
            No group memberships for this worker.
          </EmptyState>
        )}
      </CardContent>
    </Card>
  );
}
