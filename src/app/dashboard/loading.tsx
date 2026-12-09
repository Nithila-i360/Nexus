import { Skeleton } from '@/components/ui/skeleton';
export default function DashboardLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28" />
        ))}
      </div>
    </div>
  );
}
