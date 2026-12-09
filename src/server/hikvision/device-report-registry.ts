import 'server-only';
import type {
  DeviceCardEntry,
  DeviceCardReport,
  DeviceEntry,
  DeviceSyncReport,
  ExpectedEntry,
} from '@/domain/device-sync-report';
import type { HikvisionCredentials } from './config';
import {
  IsapiRequestError,
  IsapiSession,
  fetchCardPage,
  fetchUserPage,
} from './isapi-client';

/**
 * One device's sync report job, keyed by the caller (`gateId:deviceId`): a
 * pausable, resumable background pull of every user on the device, then of
 * every card. In
 * memory, like `server/tunnels/session-registry.ts`: it survives a page
 * refresh (same server process) but not a server restart.
 *
 * The job only pulls. Building the report needs database lookups (who owns
 * each unmatched key), so the action layer does that once the pull is done
 * and hands the result back through `setReport`.
 */

type JobError = { errorKind: string; message: string };

export interface DeviceReportSnapshot {
  status: 'running' | 'paused' | 'done';
  /** Which pull is in progress (or was last): users first, then cards. */
  phase: 'users' | 'cards';
  /** Users pulled so far, and the device's own total (0 until page one). */
  fetched: number;
  total: number;
  /** Same for cards. */
  cardsFetched: number;
  cardsTotal: number;
  error: JobError | null;
  /** The cards pull failed. The users report is unaffected; there is just
   *  no card list. */
  cardsError: JobError | null;
  /** Set once the pull is done and the diffs have been built. Counts only:
   *  the rows stay on the server and are read a page at a time. */
  report: {
    counts: DeviceSyncReport['counts'];
    cardCounts: DeviceCardReport['counts'] | null;
  } | null;
}

interface DeviceReportJob {
  status: DeviceReportSnapshot['status'];
  expected: ExpectedEntry[];
  phase: DeviceReportSnapshot['phase'];
  users: DeviceEntry[];
  cards: DeviceCardEntry[];
  /** Next `searchResultPosition` per pull: entries the device returned, not
   *  kept. */
  position: number;
  cardPosition: number;
  total: number;
  cardsTotal: number;
  error: JobError | null;
  cardsError: JobError | null;
  report: DeviceSyncReport | null;
  cardReport: DeviceCardReport | null;
  stopRequested: boolean;
  loopPromise: Promise<void> | null;
  tunnelUrl: string;
  deviceIp: string;
  credentials: HikvisionCredentials;
}

export interface StartReportParams {
  expected: ExpectedEntry[];
  tunnelUrl: string;
  deviceIp: string;
  credentials: HikvisionCredentials;
}

const processState = globalThis as typeof globalThis & {
  nexusDeviceReportRegistry?: Map<string, DeviceReportJob>;
};

function jobs() {
  processState.nexusDeviceReportRegistry ??= new Map();
  return processState.nexusDeviceReportRegistry;
}

function toSnapshot(job: DeviceReportJob): DeviceReportSnapshot {
  return {
    status: job.status,
    phase: job.phase,
    fetched: job.users.length,
    total: job.total,
    cardsFetched: job.cards.length,
    cardsTotal: job.cardsTotal,
    error: job.error,
    cardsError: job.cardsError,
    report: job.report
      ? {
          counts: job.report.counts,
          cardCounts: job.cardReport?.counts ?? null,
        }
      : null,
  };
}

function jobError(error: unknown): JobError {
  return {
    errorKind: error instanceof IsapiRequestError ? error.kind : 'network',
    message: error instanceof Error ? error.message : 'Device did not respond.',
  };
}

/** Pulls pages from `job.position`, checking `stopRequested` between pages.
 *  Opens one device connection per run and always closes it before
 *  returning, so a resume opens a fresh one. */
async function runLoop(key: string): Promise<void> {
  const job = jobs().get(key);
  if (!job) return;

  // Constructed inside the try: the promise is fire-and-forget, so a throw
  // here (e.g. missing socks5 credentials) must land in job.error.
  let session: IsapiSession | undefined;
  try {
    session = new IsapiSession(job.tunnelUrl, job.deviceIp, job.credentials);
    for (;;) {
      if (job.stopRequested) {
        job.status = 'paused';
        return;
      }
      if (job.phase === 'users') {
        const page = await fetchUserPage(session, job.position);
        job.total = page.totalMatches || job.total;
        job.users.push(...page.users);
        job.position += page.returnedCount;
        if (
          page.returnedCount === 0 ||
          page.responseStatus !== 'MORE' ||
          (job.total > 0 && job.position >= job.total)
        )
          job.phase = 'cards';
        continue;
      }
      // Cards are secondary: a device that rejects the card search still
      // gets its users report, so a failure here ends the pull cleanly.
      try {
        const page = await fetchCardPage(session, job.cardPosition);
        job.cardsTotal = page.totalMatches || job.cardsTotal;
        job.cards.push(...page.cards);
        job.cardPosition += page.returnedCount;
        if (
          page.returnedCount === 0 ||
          page.responseStatus !== 'MORE' ||
          (job.cardsTotal > 0 && job.cardPosition >= job.cardsTotal)
        )
          break;
      } catch (error) {
        job.cardsError = jobError(error);
        break;
      }
    }
    job.status = 'done';
  } catch (error) {
    job.error = jobError(error);
    job.status = 'done';
  } finally {
    await session?.close();
    job.loopPromise = null;
  }
}

/** Idempotent: an existing job that isn't `'done'` is returned as-is, never
 *  a second concurrent loop against the same device. */
export function startJob(
  key: string,
  params: StartReportParams,
): DeviceReportSnapshot {
  const existing = jobs().get(key);
  if (existing && existing.status !== 'done') return toSnapshot(existing);

  const job: DeviceReportJob = {
    status: 'running',
    expected: params.expected,
    phase: 'users',
    users: [],
    cards: [],
    position: 0,
    cardPosition: 0,
    total: 0,
    cardsTotal: 0,
    error: null,
    cardsError: null,
    report: null,
    cardReport: null,
    stopRequested: false,
    loopPromise: null,
    tunnelUrl: params.tunnelUrl,
    deviceIp: params.deviceIp,
    credentials: params.credentials,
  };
  jobs().set(key, job);
  job.loopPromise = runLoop(key);
  return toSnapshot(job);
}

export function getSnapshot(key: string): DeviceReportSnapshot | null {
  const job = jobs().get(key);
  return job ? toSnapshot(job) : null;
}

/** What the action layer needs to build the diff, once the pull is done
 *  cleanly and no report exists yet; null otherwise. */
export function getPendingDiff(key: string): {
  expected: ExpectedEntry[];
  users: DeviceEntry[];
  /** Null when the cards pull failed: there is no card list to build. */
  cards: DeviceCardEntry[] | null;
} | null {
  const job = jobs().get(key);
  if (!job || job.status !== 'done' || job.error || job.report) return null;
  return {
    expected: job.expected,
    users: job.users,
    cards: job.cardsError ? null : job.cards,
  };
}

/** The finished reports, rows included; server-side readers only. */
export function getReport(key: string): {
  report: DeviceSyncReport;
  cardReport: DeviceCardReport | null;
} | null {
  const job = jobs().get(key);
  return job?.report
    ? { report: job.report, cardReport: job.cardReport }
    : null;
}

export function setReport(
  key: string,
  report: DeviceSyncReport,
  cardReport: DeviceCardReport | null,
): void {
  const job = jobs().get(key);
  if (!job) return;
  job.report = report;
  job.cardReport = cardReport;
}

/** Signals the loop to stop after its in-flight page and waits for it, so it
 *  never returns while the job still holds a device connection. */
export async function pauseJob(
  key: string,
): Promise<DeviceReportSnapshot | null> {
  const job = jobs().get(key);
  if (!job) return null;
  if (job.status !== 'running') return toSnapshot(job);
  job.stopRequested = true;
  await job.loopPromise;
  return toSnapshot(job);
}

export function resumeJob(key: string): DeviceReportSnapshot | null {
  const job = jobs().get(key);
  if (!job) return null;
  if (job.status !== 'paused') return toSnapshot(job);
  job.status = 'running';
  job.stopRequested = false;
  job.loopPromise = runLoop(key);
  return toSnapshot(job);
}

/** Stops any running loop first, then discards the job: the caller starts
 *  fresh right after, with a newly resolved expected list. */
export async function discardJob(key: string): Promise<void> {
  const job = jobs().get(key);
  if (job?.status === 'running') {
    job.stopRequested = true;
    await job.loopPromise;
  }
  jobs().delete(key);
}
