'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { getGateContext } from '@/domain/gates';
import { classifyGateConnectivity } from '@/domain/gate-connectivity';
import {
  getExpectedWorkers,
  getExpectedWorkersForPairs,
  resolveDeviceEmployeeNos,
} from '@/domain/gate-sync';
import { getLatestSyncKeys } from '@/domain/workers';
import { deriveTunnelIdentity } from '@/domain/tunnel-identity';
import { getTunnelLease } from '@/server/aws/tunnel-control';
import {
  buildDeviceCardReport,
  buildDeviceSyncReport,
  pageDeviceCardRows,
  pageDeviceSyncRows,
  type DeviceCardRow,
  type DeviceCardStatus,
  type DevicePage,
  type DeviceSyncPage,
  type DeviceSyncStatus,
  type ExpectedEntry,
} from '@/domain/device-sync-report';
import { exportDeviceSyncExcel } from '@/server/reports/exporters';
import { getHikvisionCredentials } from '@/server/hikvision/config';
import {
  discardJob,
  getPendingDiff,
  getReport,
  getSnapshot,
  pauseJob,
  resumeJob,
  setReport,
  startJob,
  type DeviceReportSnapshot,
} from '@/server/hikvision/device-report-registry';

export type { DeviceReportSnapshot };

/**
 * The device sync report: every user on one device, diffed against who this
 * gate expects on it. Read-only on both sides. The device is the unit; a
 * gate's view is just its devices' reports.
 */

export type DeviceReportError =
  | { ok: false; stage: 'tunnel'; message: string }
  | { ok: false; stage: 'expected'; message: string }
  | { ok: false; stage: 'device'; errorKind: string; message: string };

export type DeviceReportActionResult =
  { ok: true; data: DeviceReportSnapshot } | DeviceReportError;

type GateContext = NonNullable<Awaited<ReturnType<typeof getGateContext>>>;

const ENVIRONMENT = process.env.TUNNEL_IOT_ENV ?? 'qa';

/** Every device hangs off the gate controller's tunnel, which must be open. */
async function resolveOpenTunnel(
  data: GateContext,
): Promise<
  { ok: true; tunnelUrl: string } | { ok: false; result: DeviceReportError }
> {
  const fail = (message: string) =>
    ({
      ok: false,
      result: { ok: false, stage: 'tunnel', message },
    }) as const;

  const { controller } = classifyGateConnectivity(data.devices, data.pairs);
  const capability = controller
    ? deriveTunnelIdentity(
        { device: controller, organisation: data.organisation },
        ENVIRONMENT,
      )
    : null;
  if (!capability?.capable)
    return fail('This gate has no tunnel-capable controller.');

  const lease = await getTunnelLease(capability.identity);
  if (lease.status === 401) return fail('Sign in as a support agent first.');
  if (lease.status !== 200 || lease.body.status !== 'up' || !lease.body.url)
    return fail('The tunnel to this gate is not open.');
  return { ok: true, tunnelUrl: lease.body.url };
}

const reportKey = (gateId: string, deviceId: string) => `${gateId}:${deviceId}`;

/**
 * Which workers this gate expects on `deviceId`. A HAC controller unions the
 * ACLs of every ACCESS_CONTOLLER pair pointing at it. An FR device is
 * whichever side(s) of the gate's traffic pair it fills: one kiosk can be
 * both entry and exit, so its expected set is the union of both sides.
 */
function expectedSourceFor(data: GateContext, deviceId: string) {
  const device = data.devices.get(deviceId);
  if (!device) return null;

  const hacPairIds = data.pairs
    .filter(
      (pair) => pair.type === 'ACCESS_CONTOLLER' && pair.device === deviceId,
    )
    .map((pair) => pair.id);
  if (hacPairIds.length)
    return { device, load: () => getExpectedWorkersForPairs(hacPairIds) };

  const traffic = classifyGateConnectivity(data.devices, data.pairs);
  const pair = traffic.trafficPair;
  const sides = (['entry', 'exit'] as const).filter(
    (side) => pair?.[side] === deviceId,
  );
  if (!pair || !sides.length) return null;
  return {
    device,
    load: async () => {
      const perSide = await Promise.all(
        sides.map((side) => getExpectedWorkers(pair.id, side)),
      );
      return [
        ...new Map(
          perSide.flat().map((worker) => [worker.workerId, worker]),
        ).values(),
      ];
    },
  };
}

/** Starts the pull, or (if one is already running or paused) just reports it. */
export async function startDeviceSyncReport(
  gateId: string,
  deviceId: string,
): Promise<DeviceReportActionResult> {
  requireActiveDatabaseConnection();
  const data = await getGateContext(gateId);
  if (!data)
    return { ok: false, stage: 'expected', message: 'Gate not found.' };

  const source = expectedSourceFor(data, deviceId);
  if (!source) {
    return {
      ok: false,
      stage: 'tunnel',
      message: 'This device is not paired to this gate.',
    };
  }

  const key = reportKey(gateId, deviceId);
  const existing = getSnapshot(key);
  if (existing && existing.status !== 'done')
    return { ok: true, data: existing };

  const tunnel = await resolveOpenTunnel(data);
  if (!tunnel.ok) return tunnel.result;

  const credentials = getHikvisionCredentials();
  if (!credentials) {
    return {
      ok: false,
      stage: 'device',
      errorKind: 'not_configured',
      message: 'HIKVISION_USERNAME/HIKVISION_PASSWORD are not set.',
    };
  }
  if (!source.device.accessControllerIp) {
    return {
      ok: false,
      stage: 'device',
      errorKind: 'network',
      message: 'This device has no configured IP address.',
    };
  }

  let expected: ExpectedEntry[];
  try {
    const workers = await source.load();
    const keys = await getLatestSyncKeys(
      data.organisation._id.toString(),
      workers.map((worker) => worker.workerId),
    );
    expected = workers.map((worker) => ({
      ...worker,
      syncKey: keys.get(worker.workerId) ?? null,
    }));
  } catch (error) {
    return {
      ok: false,
      stage: 'expected',
      message:
        error instanceof Error
          ? error.message
          : 'Could not resolve expected workers.',
    };
  }

  return {
    ok: true,
    data: startJob(key, {
      expected,
      tunnelUrl: tunnel.tunnelUrl,
      deviceIp: source.device.accessControllerIp,
      credentials,
    }),
  };
}

/**
 * The job's snapshot. The first read after a clean pull also builds the
 * report (resolving who owns each key not expected here) and keeps it on the
 * job, so later polls are free.
 */
export async function getDeviceSyncReportSnapshot(
  gateId: string,
  deviceId: string,
): Promise<DeviceReportSnapshot | null> {
  requireActiveDatabaseConnection();
  const key = reportKey(gateId, deviceId);
  const pending = getPendingDiff(key);
  if (pending) {
    const expectedKeys = new Set(
      pending.expected.flatMap((entry) =>
        entry.syncKey ? [entry.syncKey] : [],
      ),
    );
    const resolved = await resolveDeviceEmployeeNos(
      pending.users
        .map((user) => user.employeeNo)
        .filter((no) => !expectedKeys.has(no)),
    );
    const report = buildDeviceSyncReport(
      pending.expected,
      pending.users,
      resolved,
    );
    setReport(
      key,
      report,
      pending.cards ? buildDeviceCardReport(pending.cards, report.rows) : null,
    );
  }
  return getSnapshot(key);
}

export async function pauseDeviceSyncReport(
  gateId: string,
  deviceId: string,
): Promise<DeviceReportSnapshot | null> {
  requireActiveDatabaseConnection();
  return pauseJob(reportKey(gateId, deviceId));
}

export async function resumeDeviceSyncReport(
  gateId: string,
  deviceId: string,
): Promise<DeviceReportSnapshot | null> {
  requireActiveDatabaseConnection();
  return resumeJob(reportKey(gateId, deviceId));
}

/** Discards the job and starts fresh, re-resolving the expected list in case
 *  ACLs changed since the last run. */
export async function restartDeviceSyncReport(
  gateId: string,
  deviceId: string,
): Promise<DeviceReportActionResult> {
  requireActiveDatabaseConnection();
  await discardJob(reportKey(gateId, deviceId));
  return startDeviceSyncReport(gateId, deviceId);
}

const STATUSES: readonly DeviceSyncStatus[] = [
  'synced',
  'missing',
  'stale',
  'unexpected',
  'unresolved',
];
const CARD_STATUSES: readonly DeviceCardStatus[] = [
  'expected',
  'unexpected',
  'unresolved',
  'orphan',
];

/**
 * One page of the finished report, filtered by status and search. Paged on
 * the server so the browser only ever holds one page; null until the report
 * exists. Inputs come from the client, so they are narrowed here.
 */
export async function getDeviceSyncReportPage(
  gateId: string,
  deviceId: string,
  query: { statuses: string[]; search: string; page: number },
): Promise<DeviceSyncPage | null> {
  requireActiveDatabaseConnection();
  const reports = getReport(reportKey(gateId, deviceId));
  if (!reports) return null;
  return pageDeviceSyncRows(reports.report.rows, {
    statuses: STATUSES.filter((status) => query.statuses.includes(status)),
    search: String(query.search ?? '').slice(0, 100),
    page: Number(query.page),
  });
}

/** The same, for the card list; null when there is no card list (the cards
 *  pull failed, or the report isn't finished). */
export async function getDeviceCardReportPage(
  gateId: string,
  deviceId: string,
  query: { statuses: string[]; search: string; page: number },
): Promise<DevicePage<DeviceCardRow> | null> {
  requireActiveDatabaseConnection();
  const reports = getReport(reportKey(gateId, deviceId));
  if (!reports?.cardReport) return null;
  return pageDeviceCardRows(reports.cardReport.rows, {
    statuses: CARD_STATUSES.filter((status) => query.statuses.includes(status)),
    search: String(query.search ?? '').slice(0, 100),
    page: Number(query.page),
  });
}

/** The finished report (users, and cards when read) as an Excel file, through the shared exporters. Null
 *  until the pull is done and the report built. */
export async function exportDeviceSyncReport(
  gateId: string,
  deviceId: string,
): Promise<{ filename: string; contentType: string; base64: string } | null> {
  requireActiveDatabaseConnection();
  await getDeviceSyncReportSnapshot(gateId, deviceId);
  const reports = getReport(reportKey(gateId, deviceId));
  const data = await getGateContext(gateId);
  const device = data?.devices.get(deviceId);
  if (!reports || !data || !device) return null;
  const file = await exportDeviceSyncExcel(reports.report, reports.cardReport, {
    deviceName: device.name,
    deviceIp: device.accessControllerIp ?? null,
    gateName: data.gate.name,
    siteName: data.site.name,
    generatedAt: new Date().toISOString(),
  });
  return {
    filename: file.filename,
    contentType: file.contentType,
    base64: file.data.toString('base64'),
  };
}
