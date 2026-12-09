'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import { Activity, Loader2, RefreshCwIcon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/composite/copy-button';
import { getLiveDeviceView } from '@/actions/live-device-view';
import { formatDateTime } from '@/lib/utils';
import { DeviceShareMenu } from './device-share-menu';
import { useStoredGateStatuses } from './use-stored-gate-statuses';
import { formatClockDrift, formatDateTimeWithZone } from '@/lib/time-format';
import type { DeviceShareContext } from '@/lib/share/device-text';

function Field({
  label,
  value,
  copy,
}: {
  label: string;
  value: ReactNode;
  /** Text to copy; omit while the value is still a placeholder. */
  copy?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-0.5">
        <span
          className="truncate text-sm"
          title={typeof value === 'string' ? value : undefined}
        >
          {value || '—'}
        </span>
        {copy && (
          <CopyButton value={copy} aria-label={`Copy ${label.toLowerCase()}`} />
        )}
      </dd>
    </div>
  );
}

const PENDING = '??';

/** Manual "Fetch device status" — never auto-fetched (`enabled: false`).
 *  Backed by react-query so the result is cached per device for the whole
 *  session (reopening this device's view later shows it instantly, no
 *  re-click needed) and a failed refresh never blanks out the last good
 *  reading — `query.data` only ever moves forward on success; a refetch
 *  error surfaces separately via `query.error` alongside it.
 *
 *  Owns the header row so the fetch button sits beside the title, with
 *  `actions` (e.g. the worker-sync trigger) next to it. The detail grid is
 *  always shown, `??` until the first fetch. */
export function LiveDeviceView({
  gateId,
  deviceId,
  lead,
  header,
  actions,
  faces = true,
  share,
  children,
}: {
  gateId: string;
  deviceId: string | undefined;
  /** Optional top row (e.g. tabs); actions sit on its right, header drops below. */
  lead?: ReactNode;
  header: ReactNode;
  actions?: ReactNode;
  /** FR devices report face and fingerprint counts; access controllers
   *  show neither. */
  faces?: boolean;
  /** Identity for the Share menu; omit to hide it. */
  share?: DeviceShareContext;
  children?: ReactNode;
}) {
  const query = useQuery(
    queryOptions({
      queryKey: ['live-device-view', gateId, deviceId ?? ''],
      queryFn: async () => {
        if (!deviceId) throw new Error('No device selected.');
        const result = await getLiveDeviceView(gateId, deviceId);
        if (!result.ok) throw new Error(result.message);
        return result.data;
      },
      enabled: false,
    }),
  );

  const cardRef = useRef<HTMLDivElement>(null);

  // A reading taken by an earlier fetch (any tab, before a reload) fills in
  // until this card fetches its own; a fresh fetch always wins.
  const stored = useStoredGateStatuses(gateId);
  const data =
    query.data ?? (deviceId ? stored.data?.readings[deviceId] : undefined);
  const storedFailure = deviceId ? stored.data?.failures[deviceId] : undefined;
  // A failure the server remembers only counts while no newer reading exists.
  const errorMessage = query.isError
    ? query.error.message
    : storedFailure && (!data || storedFailure.failedAt > data.fetchedAt)
      ? storedFailure.message
      : undefined;
  const counts = [
    { label: 'Users', value: data?.userInfo.userNumber },
    ...(faces
      ? [
          { label: 'Faces', value: data?.faceLib?.faceRecordNumber },
          {
            label: 'Fingerprints',
            value: data?.userInfo.bindFingerprintUserNumber,
          },
        ]
      : []),
    { label: 'Cards', value: data?.cardInfo.cardNumber },
  ];

  return (
    <div ref={cardRef} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        {lead ?? <div className="min-w-0">{header}</div>}
        <div data-share-exclude className="flex shrink-0 gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={!deviceId || query.isFetching}
            onClick={() => query.refetch()}
          >
            {query.isFetching ? (
              <Loader2 className="size-4 animate-spin" />
            ) : data ? (
              <RefreshCwIcon className="size-4" />
            ) : (
              <Activity className="size-4" />
            )}
            {data ? 'Refresh status' : 'Fetch device status'}
          </Button>
          {share && (
            <DeviceShareMenu context={share} data={data} cardRef={cardRef} />
          )}
          {actions}
        </div>
      </div>
      {lead && <div className="min-w-0">{header}</div>}
      {children && <div className="space-y-2">{children}</div>}
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2.5">
        <Field label="Model" value={data ? data.deviceInfo.model : PENDING} />
        <Field
          label="Serial No"
          value={data ? data.deviceInfo.serialNumber : PENDING}
          copy={data?.deviceInfo.serialNumber}
        />
        <Field
          label="Firmware"
          value={
            data
              ? `${data.deviceInfo.firmwareVersion} ${data.deviceInfo.firmwareReleasedDate}`.trim()
              : PENDING
          }
        />
        <Field label="Timezone" value={data ? data.time.timeZone : PENDING} />
        <Field
          label="Device time"
          value={data ? formatDateTime(data.time.localTime) : PENDING}
        />
        <Field
          label="Clock"
          value={
            data
              ? formatClockDrift(data.time.localTime, data.fetchedAt)
              : PENDING
          }
        />
      </dl>
      <dl
        className={`grid gap-2 rounded-md bg-muted/50 px-3 py-2.5 text-center ${
          counts.length === 4 ? 'grid-cols-4' : 'grid-cols-2'
        }`}
      >
        {counts.map((count) => (
          <div key={count.label}>
            <dd className="font-heading text-lg font-semibold">
              {count.value?.toLocaleString() ?? PENDING}
            </dd>
            <dt className="text-xs text-muted-foreground">{count.label}</dt>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        {data
          ? `Fetched ${formatDateTimeWithZone(data.fetchedAt)}`
          : 'Not fetched yet'}
      </p>
      {errorMessage && (
        <p role="status" className="text-xs text-status-error">
          {data && "Couldn't refresh — showing the last known status. "}
          {errorMessage}
        </p>
      )}
    </div>
  );
}
