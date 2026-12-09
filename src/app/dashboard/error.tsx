'use client';
import { Button } from '@/components/ui/button';
export default function DashboardError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="rounded-lg border p-8 text-center">
      <h1 className="text-lg font-semibold">
        Couldn&apos;t load dashboard data
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Check the database connection and try again.
      </p>
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
