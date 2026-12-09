'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { HAMMERTECH_ERROR_MESSAGES } from '@/server/hammertech/client';
import { getSite } from '@/domain/sites';
import {
  getHammertechEnabled,
  getHammertechProject as getTpcProject,
} from '@/domain/hammertech-site';
import {
  getHammertechProject,
  hammertechProjectErrorMessage,
} from '@/domain/hammertech-project';
import {
  hammertechProjectChecks,
  type HammertechProjectCheck,
} from '@/domain/hammertech-project-checks';
import {
  visibleHammertechProject,
  type VisibleHammertechProject,
} from '@/domain/hammertech-project-format';

export type HammertechProjectResult =
  | { ok: false; message: string }
  | {
      ok: true;
      /** Only the fields support may see. */
      project: VisibleHammertechProject;
      fetchedAt: string;
      cached: boolean;
      checks: HammertechProjectCheck[];
      tpc: { name: string | null; timezone: string | null };
    };

/**
 * On-demand live HammerTech project for the Site page. The HammerTech
 * project id comes from the site's TPC project, never from the browser.
 * Read-only; cached for five minutes unless `forceRefresh`. Failures come
 * back as a fixed user-facing message, never the error itself.
 */
export async function loadHammertechProject(
  orgId: string,
  siteId: string,
  { forceRefresh = false }: { forceRefresh?: boolean } = {},
): Promise<HammertechProjectResult> {
  requireActiveDatabaseConnection();
  const site = await getSite(orgId, siteId);
  if (!site) return { ok: false, message: 'Site not found.' };
  const tpc = await getTpcProject(siteId);
  if (!tpc?.ht_projectId)
    return { ok: false, message: "This site isn't linked to HammerTech." };
  if (!(await getHammertechEnabled(orgId)))
    return { ok: false, message: HAMMERTECH_ERROR_MESSAGES.NOT_ENABLED };

  try {
    const read = await getHammertechProject(orgId, tpc.ht_projectId, {
      forceRefresh: forceRefresh === true,
    });
    return {
      ok: true,
      project: visibleHammertechProject(read.project),
      fetchedAt: read.fetchedAt,
      cached: read.cached,
      checks: hammertechProjectChecks({ project: read.project, tpc }),
      tpc: { name: tpc.name ?? null, timezone: tpc.timezone ?? null },
    };
  } catch (error) {
    return { ok: false, message: hammertechProjectErrorMessage(error) };
  }
}
