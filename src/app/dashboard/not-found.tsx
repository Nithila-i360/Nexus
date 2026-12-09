import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { routes } from '@/lib/routes';
export default function NotFound() {
  return (
    <div className="rounded-lg border p-8 text-center">
      <h1 className="text-lg font-semibold">Record not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The requested hierarchy record does not exist.
      </p>
      <Button asChild className="mt-4">
        <Link href={routes.organisations()}>Browse organisations</Link>
      </Button>
    </div>
  );
}
