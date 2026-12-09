import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Entry point to a device's sync report page. */
export function SyncReportLink({ href }: { href: string }) {
  return (
    <Button size="sm" variant="outline" asChild>
      <Link href={href}>Sync report</Link>
    </Button>
  );
}
