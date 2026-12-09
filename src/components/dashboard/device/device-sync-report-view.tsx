'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  exportDeviceSyncReport,
  getDeviceCardReportPage,
  getDeviceSyncReportPage,
  getDeviceSyncReportSnapshot,
  pauseDeviceSyncReport,
  restartDeviceSyncReport,
  resumeDeviceSyncReport,
  startDeviceSyncReport,
  type DeviceReportSnapshot,
} from '@/actions/device-sync-report';
import type {
  DeviceCardStatus,
  DeviceSyncStatus,
} from '@/domain/device-sync-report';
import { downloadBase64 } from '@/lib/download';
import { routes } from '@/lib/routes';
import { cn } from 'cn';
import { PagedReport } from './paged-report';

type BadgeStyle = {
  variant: 'default' | 'destructive' | 'outline' | 'secondary';
  tone: string;
};

const STATUS_LABEL: Record<DeviceSyncStatus, string> = {
  synced: 'In sync',
  missing: 'Not on device',
  stale: 'Outdated entry',
  unexpected: 'Not on access list',
  unresolved: 'Unknown user',
};

const STATUS_HELP: Record<DeviceSyncStatus, string> = {
  synced: 'On the device under the worker’s current key.',
  missing: 'Expected at this gate, but not on the device.',
  stale: 'On the device under an older key of an expected worker.',
  unexpected: 'On the device, but not in this gate’s access list.',
  unresolved:
    'On the device, nexus cannot tell who they are. Employee no. shown.',
};

const STATUS_BADGE: Record<DeviceSyncStatus, BadgeStyle> = {
  synced: { variant: 'default', tone: '' },
  missing: { variant: 'destructive', tone: '' },
  stale: { variant: 'outline', tone: 'text-status-warning' },
  unexpected: { variant: 'outline', tone: 'text-status-warning' },
  unresolved: { variant: 'secondary', tone: '' },
};

const STATUSES = Object.keys(STATUS_LABEL) as DeviceSyncStatus[];

const CARD_LABEL: Record<DeviceCardStatus, string> = {
  expected: 'On access list',
  unexpected: 'Not on access list',
  unresolved: 'Unknown user',
  orphan: 'No matching user',
};

const CARD_HELP: Record<DeviceCardStatus, string> = {
  expected: 'Held by a worker this gate expects.',
  unexpected: 'Held by a user this gate does not expect.',
  unresolved: 'Held by a device user that matches no known worker.',
  orphan: 'Its employee no. is not a user on the device.',
};

const CARD_BADGE: Record<DeviceCardStatus, BadgeStyle> = {
  expected: { variant: 'default', tone: '' },
  unexpected: { variant: 'outline', tone: 'text-status-warning' },
  unresolved: { variant: 'secondary', tone: '' },
  orphan: { variant: 'destructive', tone: '' },
};

const CARD_STATUSES = Object.keys(CARD_LABEL) as DeviceCardStatus[];

const ERROR_COPY: Record<string, string> = {
  auth: 'Authentication failed while reading the device.',
  network: 'Device is not responding through the tunnel.',
  parse: 'Device returned an unexpected response.',
  not_configured:
    'Live status is not configured (HIKVISION_USERNAME/PASSWORD or TUNNEL_SOCKS5_USERNAME/PASSWORD).',
};

const POLL_MS = 2000;

const USER_GRID = 'grid-cols-[7rem_1fr_14rem_9rem] max-md:grid-cols-[7rem_1fr]';
const CARD_GRID =
  'grid-cols-[7rem_1fr_11rem_14rem_8rem] max-md:grid-cols-[7rem_1fr_11rem]';

/**
 * One device's sync report: read every user (then every card) on the device
 * and show them against this gate's access list, a page at a time (the rows
 * stay on the server). Read-only. The pull is a pausable server job (see
 * `device-report-registry.ts`), so a page refresh picks it back up; it never
 * starts on its own, because it reads a live device.
 */
export function DeviceSyncReportView({
  orgId,
  siteId,
  gateId,
  deviceId,
}: {
  orgId: string;
  siteId: string;
  gateId: string;
  deviceId: string;
}) {
  const [snapshot, setSnapshot] = useState<DeviceReportSnapshot | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Bumped on every re-run so the tables remount with fresh filters and page.
  const [run, setRun] = useState(0);

  // Observe an existing job (running, paused or done); never starts one.
  useEffect(() => {
    let cancelled = false;
    getDeviceSyncReportSnapshot(gateId, deviceId).then((existing) => {
      if (cancelled) return;
      setSnapshot(existing);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [gateId, deviceId]);

  // Poll while running: an in-memory lookup, no device I/O.
  useEffect(() => {
    if (snapshot?.status !== 'running') return;
    const id = setInterval(async () => {
      const next = await getDeviceSyncReportSnapshot(gateId, deviceId);
      if (next) setSnapshot(next);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [snapshot?.status, gateId, deviceId]);

  const fetchUsers = useCallback(
    (query: { statuses: DeviceSyncStatus[]; search: string; page: number }) =>
      getDeviceSyncReportPage(gateId, deviceId, query),
    [gateId, deviceId],
  );
  const fetchCards = useCallback(
    (query: { statuses: DeviceCardStatus[]; search: string; page: number }) =>
      getDeviceCardReportPage(gateId, deviceId, query),
    [gateId, deviceId],
  );

  async function begin(restart: boolean) {
    setBusy(true);
    setStartError(null);
    if (restart) {
      setSnapshot(null);
      setRun((current) => current + 1);
    }
    try {
      const result = await (restart
        ? restartDeviceSyncReport(gateId, deviceId)
        : startDeviceSyncReport(gateId, deviceId));
      if (result.ok) setSnapshot(result.data);
      else setStartError(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function control(
    action: typeof pauseDeviceSyncReport | typeof resumeDeviceSyncReport,
  ) {
    setBusy(true);
    try {
      const next = await action(gateId, deviceId);
      if (next) setSnapshot(next);
    } finally {
      setBusy(false);
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const file = await exportDeviceSyncReport(gateId, deviceId);
      if (file) downloadBase64(file.filename, file.contentType, file.base64);
    } finally {
      setExporting(false);
    }
  }

  // Loading, idle and running share one card shape (a single 2rem row) so
  // the page does not shift as the state changes.
  if (!loaded) {
    return (
      <Card className="gap-3 border p-5 shadow-sm">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-32" />
        </div>
      </Card>
    );
  }

  if (!snapshot) {
    return (
      <Card className="gap-3 border p-5 shadow-sm">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">Not run yet</span>
          <Button size="sm" disabled={busy} onClick={() => begin(false)}>
            Run sync report
          </Button>
        </div>
        {startError && (
          <p className="text-sm text-status-error">{startError}</p>
        )}
      </Card>
    );
  }

  const report = snapshot.report;
  const cardCounts = report?.cardCounts ?? null;
  const fetched =
    snapshot.phase === 'users' ? snapshot.fetched : snapshot.cardsFetched;
  const total =
    snapshot.phase === 'users' ? snapshot.total : snapshot.cardsTotal;
  const percent = total
    ? Math.min(100, Math.round((fetched / total) * 100))
    : 0;
  const pulling = snapshot.status !== 'done';

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3 border p-5 shadow-sm">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          {pulling ? (
            <Progress value={percent} className="max-w-md flex-1" />
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums">
                {snapshot.fetched}
              </span>
              <span className="text-sm text-muted-foreground">
                {snapshot.total ? `/ ${snapshot.total} ` : ''}users read from
                the device
              </span>
            </div>
          )}
          <div className="flex gap-1.5">
            {snapshot.status === 'running' && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy}
                onClick={() => control(pauseDeviceSyncReport)}
              >
                <Pause className="size-3.5" />
                Pause
              </Button>
            )}
            {snapshot.status === 'paused' && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy}
                onClick={() => control(resumeDeviceSyncReport)}
              >
                <Play className="size-3.5" />
                Resume
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={busy}
              onClick={() => begin(true)}
            >
              <RotateCcw className="size-3.5" />
              Run again
            </Button>
            {report && (
              <Button
                size="sm"
                className="gap-1.5"
                disabled={exporting}
                onClick={exportExcel}
              >
                <Download className="size-3.5" />
                Export Excel
              </Button>
            )}
          </div>
        </div>
        {snapshot.status === 'paused' && (
          <p className="text-xs text-muted-foreground">
            Paused. The report is built once every user and card has been read.
          </p>
        )}
        {snapshot.error && (
          <p className="text-sm text-status-error">
            {ERROR_COPY[snapshot.error.errorKind] ?? snapshot.error.message}{' '}
            Read {snapshot.fetched} users before it stopped; run again to retry.
          </p>
        )}
        {startError && (
          <p className="text-sm text-status-error">{startError}</p>
        )}
      </Card>

      {report && (
        <Tabs defaultValue="users">
          <TabsList>
            <TabsTrigger value="users">
              Users ({report.counts.onDevice})
            </TabsTrigger>
            <TabsTrigger value="cards">
              Cards ({cardCounts?.onDevice ?? '–'})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <Card className="gap-0 overflow-hidden border p-0 shadow-sm">
              <div className="grid gap-px border-b bg-border sm:grid-cols-2 lg:grid-cols-7">
                <Tile label="Read from device" value={report.counts.onDevice} />
                <Tile label="On access list" value={report.counts.expected} />
                {STATUSES.map((status) => (
                  <Tile
                    key={status}
                    label={STATUS_LABEL[status]}
                    value={report.counts[status]}
                    title={STATUS_HELP[status]}
                  />
                ))}
              </div>
              {report.counts.noKey > 0 && (
                <p className="border-b px-4 py-2 text-xs text-muted-foreground">
                  {report.counts.noKey} expected{' '}
                  {report.counts.noKey === 1 ? 'worker has' : 'workers have'} no
                  employee no. yet, so can’t be looked for.
                </p>
              )}
              <PagedReport
                key={`users-${run}`}
                statuses={STATUSES.map((status) => ({
                  value: status,
                  label: STATUS_LABEL[status],
                  help: STATUS_HELP[status],
                  count: report.counts[status],
                }))}
                fetchPage={fetchUsers}
                searchPlaceholder="Search name or employee no.…"
                gridClass={USER_GRID}
                header={
                  <>
                    <span>Status</span>
                    <span>Name</span>
                    <span>Employee no.</span>
                    <span>Valid until</span>
                  </>
                }
                rowKey={(row) =>
                  `${row.status}:${row.employeeNo ?? row.workerId}`
                }
                renderRow={(row) => (
                  <>
                    <StatusBadge
                      label={STATUS_LABEL[row.status]}
                      style={STATUS_BADGE[row.status]}
                    />
                    <OwnerName
                      orgId={orgId}
                      workerId={row.workerId}
                      name={row.name}
                    />
                    <span className="truncate font-mono text-xs max-md:hidden">
                      {row.employeeNo ?? '—'}
                    </span>
                    <span className="truncate text-xs text-muted-foreground max-md:hidden">
                      {row.validTo ? row.validTo.replace('T', ' ') : '—'}
                    </span>
                  </>
                )}
              />
            </Card>
          </TabsContent>

          <TabsContent value="cards">
            {cardCounts ? (
              <Card className="gap-0 overflow-hidden border p-0 shadow-sm">
                <div className="grid gap-px border-b bg-border sm:grid-cols-2 lg:grid-cols-5">
                  <Tile label="Read from device" value={cardCounts.onDevice} />
                  {CARD_STATUSES.map((status) => (
                    <Tile
                      key={status}
                      label={CARD_LABEL[status]}
                      value={cardCounts[status]}
                      title={CARD_HELP[status]}
                    />
                  ))}
                </div>
                <p className="border-b px-4 py-2 text-xs text-muted-foreground">
                  Cards are shown as the device holds them, with their owner’s
                  standing from the Users tab. They are not yet matched against
                  nexus access keys.
                </p>
                <PagedReport
                  key={`cards-${run}`}
                  statuses={CARD_STATUSES.map((status) => ({
                    value: status,
                    label: CARD_LABEL[status],
                    help: CARD_HELP[status],
                    count: cardCounts[status],
                  }))}
                  fetchPage={fetchCards}
                  searchPlaceholder="Search name, card number or employee no.…"
                  gridClass={CARD_GRID}
                  header={
                    <>
                      <span>Owner</span>
                      <span>Name</span>
                      <span>Card number</span>
                      <span>Employee no.</span>
                      <span>Type</span>
                    </>
                  }
                  rowKey={(row) => `${row.employeeNo}:${row.cardNo}`}
                  renderRow={(row) => (
                    <>
                      <StatusBadge
                        label={CARD_LABEL[row.status]}
                        style={CARD_BADGE[row.status]}
                      />
                      <OwnerName
                        orgId={orgId}
                        workerId={row.workerId}
                        name={row.name}
                      />
                      <span className="truncate font-mono text-xs">
                        {row.cardNo}
                      </span>
                      <span className="truncate font-mono text-xs max-md:hidden">
                        {row.employeeNo}
                      </span>
                      <span className="truncate text-xs text-muted-foreground max-md:hidden">
                        {row.cardType ?? '—'}
                        {row.leaderCard ? ' · leader' : ''}
                      </span>
                    </>
                  )}
                />
              </Card>
            ) : (
              <Card className="border p-5 text-sm shadow-sm">
                <p className="text-status-error">
                  {snapshot.cardsError
                    ? (ERROR_COPY[snapshot.cardsError.errorKind] ??
                      snapshot.cardsError.message)
                    : 'The card list is not available.'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  The users report is unaffected. Run again to retry the cards.
                </p>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      )}

      <p className="text-xs text-muted-foreground">
        <Link
          className="hover:underline"
          href={routes.device(orgId, siteId, gateId, deviceId)}
        >
          Back to device
        </Link>
      </p>
    </div>
  );
}

function StatusBadge({ label, style }: { label: string; style: BadgeStyle }) {
  return (
    <Badge variant={style.variant} className={cn('w-fit', style.tone)}>
      {label}
    </Badge>
  );
}

function OwnerName({
  orgId,
  workerId,
  name,
}: {
  orgId: string;
  workerId: string | null;
  name: string;
}) {
  return (
    <span className="min-w-0 truncate">
      {workerId ? (
        <Link className="hover:underline" href={routes.worker(orgId, workerId)}>
          {name || 'Unnamed worker'}
        </Link>
      ) : (
        name || <span className="text-muted-foreground">No name on device</span>
      )}
    </span>
  );
}

function Tile({
  label,
  value,
  title,
}: {
  label: string;
  value: number;
  title?: string;
}) {
  return (
    <div className="bg-card p-3" title={title}>
      <div className="text-xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
