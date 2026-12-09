import 'server-only';
import { databaseTenant } from '@/domain/database/shared';
import {
  HAMMERTECH_ERROR_MESSAGES,
  HammertechError,
  hammertechFetch,
} from '@/server/hammertech/client';
import { storeGet, storeSet } from '@/server/hammertech/store';
import {
  parseHammertechProject,
  type HammertechProject,
} from './hammertech-project-format';

/** How long a fetched project is reused before HammerTech is asked again. */
const CACHE_TTL_SECONDS = 5 * 60;

const cacheKey = (orgId: string, htProjectId: string) =>
  `nexus:hammertech:project:${databaseTenant().toLowerCase()}:${orgId}:${htProjectId}`;

export const HAMMERTECH_PROJECT_NOT_FOUND =
  "This HammerTech project no longer exists, or this account can't see it.";

export interface HammertechProjectRead {
  project: HammertechProject;
  /** When it was fetched from HammerTech, ISO. */
  fetchedAt: string;
  /** Served from the cache rather than a new request. */
  cached: boolean;
}

async function readCached(key: string) {
  const raw = await storeGet(key);
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw) as {
      project?: unknown;
      fetchedAt?: unknown;
    };
    const project = parseHammertechProject(cached.project);
    return project && typeof cached.fetchedAt === 'string'
      ? { project, fetchedAt: cached.fetchedAt }
      : null;
  } catch {
    return null;
  }
}

/**
 * One HammerTech project (GET /Projects/{id}), parsed. Cached for five
 * minutes per IronGate tenant, organisation and project; `forceRefresh`
 * skips the cached copy and replaces it. Throws HammertechError (a 404 is
 * `BAD_RESPONSE` with status 404: see hammertechProjectErrorMessage).
 */
export async function getHammertechProject(
  orgId: string,
  htProjectId: string,
  { forceRefresh = false }: { forceRefresh?: boolean } = {},
): Promise<HammertechProjectRead> {
  const key = cacheKey(orgId, htProjectId);
  if (!forceRefresh) {
    const cached = await readCached(key);
    if (cached) return { ...cached, cached: true };
  }

  const raw = await hammertechFetch<unknown>(
    orgId,
    `/Projects/${encodeURIComponent(htProjectId)}`,
  );
  const project = parseHammertechProject(raw);
  if (!project) throw new HammertechError('BAD_RESPONSE', orgId);
  const fetchedAt = new Date().toISOString();
  await storeSet(
    key,
    JSON.stringify({ project, fetchedAt }),
    CACHE_TTL_SECONDS,
  );
  return { project, fetchedAt, cached: false };
}

/** User-facing text for a failed getHammertechProject. Never the error itself. */
export function hammertechProjectErrorMessage(error: unknown): string {
  if (!(error instanceof HammertechError))
    return "Couldn't load the HammerTech project. Try again.";
  if (error.status === 404) return HAMMERTECH_PROJECT_NOT_FOUND;
  return HAMMERTECH_ERROR_MESSAGES[error.kind];
}
