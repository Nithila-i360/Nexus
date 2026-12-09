'use client';

import { Button } from '@/components/ui/button';

/**
 * The Load more button under a `useCursorList` table. Hidden once there are
 * no more pages; after a failed fetch it becomes a retry.
 */
export function LoadMore({
  hasMore,
  pending,
  error,
  loadMore,
}: {
  hasMore: boolean;
  pending: boolean;
  error: boolean;
  loadMore: () => void;
}) {
  if (!hasMore) return null;
  return (
    <div className="flex justify-center pt-3">
      <Button
        variant="secondary"
        size="sm"
        disabled={pending}
        onClick={loadMore}
      >
        {pending ? 'Loading…' : error ? 'Retry loading' : 'Load more'}
      </Button>
    </div>
  );
}
