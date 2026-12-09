import { Skeleton } from '@/components/ui/skeleton';
import { getAccountSummary } from '@/domain/accounts';

export function GateCreatedBySkeleton() {
  return <Skeleton className="inline-block h-3 w-32 align-middle" />;
}

/** Streams in beside the gate description; falls back to the raw `createdBy`. */
export async function GateCreatedBy({
  createdBy,
}: {
  createdBy?: string | null;
}) {
  if (!createdBy) return null;
  const account = await getAccountSummary(createdBy);
  return (
    <span className="text-xs">
      Created by{' '}
      {account ? (
        <>
          {account.name || account.email}
          {account.name && account.email && ` (${account.email})`}
        </>
      ) : (
        <span className="font-mono">{createdBy}</span>
      )}
    </span>
  );
}
