import { listAccessKeysByUser } from '@/domain/workers';
import { WorkerAccessKeysList } from './worker-access-keys-list';

export { WorkerAccessKeysSkeleton } from './worker-access-keys-list';

/**
 * A worker's access keys: the first page renders on the server, Load more
 * fetches the rest. Only the projected display values reach the client —
 * never the QR or fingerprint secrets.
 */
export async function WorkerAccessKeys({
  orgId,
  workerId,
}: {
  orgId: string;
  workerId: string;
}) {
  const initialPage = await listAccessKeysByUser(orgId, workerId, null);
  return (
    <WorkerAccessKeysList
      orgId={orgId}
      workerId={workerId}
      initialPage={initialPage}
    />
  );
}
