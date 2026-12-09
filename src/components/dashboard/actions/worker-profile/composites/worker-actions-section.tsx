/**
 * WorkerActionsSection — the Actions section of the Worker Profile page.
 * Reuses ActionsKpiSection / ActionsTableSection wholesale rather than
 * worker-specific versions of either. NOT wrapped in its own
 * ActionsRangeProvider — that's the caller's job (defaultRange="allTime"
 * for this page).
 */

import { ActionsKpiSection } from '../../composites/actions-kpi-section';
import { ActionsTableSection } from '../../composites/actions-table-section';
import type { ActionTotals } from '../../primitives/types';

export interface WorkerActionsSectionProps {
  organizationId: string;
  workerId: string;
  workerName: string;
  initialTotals: ActionTotals;
  /** This worker's own past/active assignments — populates the Project
   *  filter. Omit (or pass an empty array) to hide that filter. */
  projectOptions?: Array<{ id: string; name: string }>;
}

const WORKER_PROFILE_COLUMNS = {
  user: false,
  userType: false,
  organization: false,
  site: true,
  employer: true,
  jobRole: true,
  gate: true,
  device: true,
  kind: true,
  time: true,
};

export function WorkerActionsSection({
  organizationId,
  workerId,
  workerName,
  initialTotals,
  projectOptions,
}: WorkerActionsSectionProps) {
  return (
    <>
      <ActionsKpiSection
        scope={{ kind: 'worker', workerId }}
        initialTotals={initialTotals}
      />
      <ActionsTableSection
        scope={{ kind: 'worker', organizationId, workerId, workerName }}
        projectOptions={projectOptions}
        columns={WORKER_PROFILE_COLUMNS}
        paginated
      />
    </>
  );
}
