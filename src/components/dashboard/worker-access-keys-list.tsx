'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { CopyButton } from '@/components/composite/copy-button';
import { formatDateTime } from '@/lib/utils';
import { useCursorList } from '@/hooks/use-cursor-list';
import type { Page } from '@/lib/pagination/page';
import type { AccessKeyListRow } from '@/domain/workers';
import { accessKeyKindLabel, FINGER_PRINT_KIND } from '@/domain/access-keys';
import { creatorSource } from '@/domain/worker-source';
import { fetchWorkerAccessKeysPage } from '@/actions/worker-lists';
import { AccessKeyStatusBadge } from './access-key-status-badge';
import { LoadMore } from './load-more';

const COLUMNS = ['Key', 'Type', 'Status', 'Valid', 'Source', 'Created'];

function KeyCell({ accessKey }: { accessKey: AccessKeyListRow }) {
  if (accessKey.kind === FINGER_PRINT_KIND)
    return accessKey.fingerprintEnrolledAt ? (
      <div>
        <div className="font-medium text-slate-900">Fingerprint enrolled</div>
        <div className="text-xs text-muted-foreground">
          {formatDateTime(accessKey.fingerprintEnrolledAt)}
        </div>
      </div>
    ) : (
      <span className="text-muted-foreground">No fingerprint data</span>
    );
  const { legibleKey, signature } = accessKey;
  if (!legibleKey) return <span className="text-muted-foreground">—</span>;
  return (
    <div>
      <div className="flex items-center gap-0.5">
        <span className="font-mono font-medium text-slate-900">
          {legibleKey}
        </span>
        <CopyButton value={legibleKey} aria-label="Copy key number" />
      </div>
      {signature && signature !== legibleKey && (
        <div className="text-xs text-muted-foreground">
          Signature: <span className="font-mono">{signature}</span>
        </div>
      )}
    </div>
  );
}

function validity({ availableFrom, availableTo }: AccessKeyListRow) {
  if (!availableFrom && !availableTo) return 'No expiry';
  return `${availableFrom ? formatDateTime(availableFrom) : '—'} – ${
    availableTo ? formatDateTime(availableTo) : 'No expiry'
  }`;
}

function SourceCell({ createdBy }: { createdBy: string | null }) {
  const creator = creatorSource(createdBy);
  // TODO: resolve the account's identity from dtvd_auth.accounts.
  const detail =
    creator.source === 'HAMMERTECH'
      ? 'Created by the HammerTech sync'
      : creator.createdByKind === 'ACCOUNT'
        ? `Added by account ${creator.accountId}`
        : `Created by ${creator.raw ?? 'unknown'}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="cursor-default">
          {creator.source === 'HAMMERTECH' ? 'HammerTech' : 'IGT'}
        </span>
      </TooltipTrigger>
      <TooltipContent>{detail}</TooltipContent>
    </Tooltip>
  );
}

function AccessKeysTable({ children }: { children: ReactNode }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {COLUMNS.map((column) => (
            <TableHead key={column} className="font-semibold text-xs uppercase">
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}

/**
 * A worker's access keys, read-only, 10 at a time with Load more. Rows are
 * display values built on the server — never the QR or fingerprint secrets.
 */
export function WorkerAccessKeysList({
  orgId,
  workerId,
  initialPage,
}: {
  orgId: string;
  workerId: string;
  initialPage: Page<AccessKeyListRow>;
}) {
  const { items, hasMore, pending, error, loadMore } = useCursorList({
    queryKey: ['worker-access-keys', orgId, workerId],
    fetchPage: (cursor) => fetchWorkerAccessKeysPage(orgId, workerId, cursor),
    getKey: (accessKey) => accessKey.id,
    initialPage,
  });
  return (
    <>
      <AccessKeysTable>
        {items.map((accessKey) => (
          <TableRow key={accessKey.id}>
            <TableCell>
              <KeyCell accessKey={accessKey} />
            </TableCell>
            <TableCell className="text-muted-foreground">
              {accessKeyKindLabel(accessKey.kind)}
            </TableCell>
            <TableCell>
              <AccessKeyStatusBadge
                status={accessKey.status}
                rawStatus={accessKey.rawStatus}
              />
            </TableCell>
            <TableCell className="text-muted-foreground">
              {validity(accessKey)}
            </TableCell>
            <TableCell className="text-muted-foreground">
              <SourceCell createdBy={accessKey.createdBy} />
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDateTime(accessKey.createdAt)}
            </TableCell>
          </TableRow>
        ))}
        {!items.length && (
          <TableRow>
            <TableCell
              colSpan={COLUMNS.length}
              className="text-center py-6 text-muted-foreground"
            >
              No access keys for this worker.
            </TableCell>
          </TableRow>
        )}
      </AccessKeysTable>
      <LoadMore
        hasMore={hasMore}
        pending={pending}
        error={error}
        loadMore={loadMore}
      />
    </>
  );
}

export function WorkerAccessKeysSkeleton() {
  return (
    <AccessKeysTable>
      {[0, 1].map((row) => (
        <TableRow key={row}>
          {COLUMNS.map((column) => (
            <TableCell key={column}>
              <Skeleton className="h-4 w-20" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </AccessKeysTable>
  );
}
