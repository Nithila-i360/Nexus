import type { Ref } from 'react';
import type {
  DeviceFailure,
  StoredGateStatuses,
} from '@/actions/gate-device-status';
import type { LiveDeviceView } from '@/actions/live-device-view';
import { formatClockDrift, formatDateTimeWithZone } from '@/lib/time-format';
import { formatDeviceTitle } from '@/lib/share/device-text';
import {
  formatFailure,
  formatUnfetchedHeading,
  splitByAttempt,
  type GateShareDevice,
} from './gate-share-text';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm">{value || 'N/A'}</dd>
    </div>
  );
}

function DeviceBlock({
  device,
  data,
  failure,
}: {
  device: GateShareDevice;
  data?: LiveDeviceView;
  failure?: DeviceFailure;
}) {
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <p className="font-medium">{device.title}</p>
        {device.brand && (
          <p className="text-xs text-muted-foreground">{device.brand}</p>
        )}
      </div>
      {failure && (
        <div className="text-xs text-status-error">
          {formatFailure(failure, Boolean(data)).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {data && <Reading device={device} data={data} />}
    </section>
  );
}

function Reading({
  device,
  data,
}: {
  device: GateShareDevice;
  data: LiveDeviceView;
}) {
  const { deviceInfo, userInfo, cardInfo, faceLib, time } = data;
  const counts = [
    { label: 'Users', value: userInfo.userNumber },
    ...(faceLib
      ? [
          { label: 'Faces', value: faceLib.faceRecordNumber },
          { label: 'Fingerprints', value: userInfo.bindFingerprintUserNumber },
        ]
      : []),
    { label: 'Cards', value: cardInfo.cardNumber },
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2.5">
        <Row label="Model" value={deviceInfo.model} />
        <Row label="Serial No" value={deviceInfo.serialNumber} />
        <Row label="IP" value={device.ip ?? ''} />
        <Row
          label="Firmware"
          value={`${deviceInfo.firmwareVersion} ${deviceInfo.firmwareReleasedDate}`.trim()}
        />
        <Row label="Timezone" value={time.timeZone} />
        <Row
          label="Clock"
          value={formatClockDrift(time.localTime, data.fetchedAt)}
        />
      </dl>
      <dl
        className="grid gap-2 rounded-md bg-muted/50 px-3 py-2.5 text-center"
        style={{ gridTemplateColumns: `repeat(${counts.length}, 1fr)` }}
      >
        {counts.map((count) => (
          <div key={count.label}>
            <dd className="font-heading text-lg font-semibold">
              {count.value.toLocaleString()}
            </dd>
            <dt className="text-xs text-muted-foreground">{count.label}</dt>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Checked {formatDateTimeWithZone(data.fetchedAt)}
      </p>
    </>
  );
}

/** What "Copy as image" photographs: every device with a stored reading, one
 *  block each. Rendered off-screen at click time, never shown to the user. */
export function GateSnapshotCard({
  devices,
  stored,
  ref,
}: {
  devices: GateShareDevice[];
  stored: StoredGateStatuses;
  ref: Ref<HTMLDivElement>;
}) {
  const { attempted, unfetched } = splitByAttempt(devices, stored);
  return (
    <div ref={ref} className="w-[440px] space-y-3 bg-background">
      {attempted.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No device status has been fetched yet.
        </p>
      )}
      {attempted.map((device) => (
        <DeviceBlock
          key={device.id}
          device={device}
          data={stored.readings[device.id]}
          failure={stored.failures[device.id]}
        />
      ))}
      {unfetched.length > 0 && (
        <section className="space-y-1 rounded-lg border border-dashed p-4">
          <p className="text-sm font-medium">
            {formatUnfetchedHeading(unfetched.length, devices.length)}
          </p>
          <ul className="text-xs text-muted-foreground">
            {unfetched.map((device) => (
              <li key={device.id}>{formatDeviceTitle(device)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
