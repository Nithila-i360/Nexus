import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { routes } from '@/lib/routes';

interface WorkerSummaryProps {
  total: number;
  active: number;
  inactive: number;
  orgId: string;
  /**
   * Where "View all workers" points. Defaults to the org-wide worker list;
   * pass an in-page anchor (e.g. "#site-workers") when a scoped worker
   * table already sits on the same page, such as the site page.
   */
  href?: string;
  /**
   * Set false to omit the "View all workers" link entirely — e.g. the site
   * page, where the scoped worker table already sits right below this card.
   */
  showViewAllLink?: boolean;
  /** Label under the total; defaults to "Total Workers". */
  totalLabel?: string;
  /** Controls shown at the top left, e.g. the org page's visitors switch. */
  actions?: ReactNode;
}

export function WorkerSummaryCard({
  total,
  active,
  inactive,
  orgId,
  href,
  showViewAllLink = true,
  totalLabel = 'Total Workers',
  actions,
}: WorkerSummaryProps) {
  return (
    <Card className="border p-5 shadow-sm">
      <div className="space-y-4">
        {(showViewAllLink || actions) && (
          <div className="flex items-center justify-between gap-4">
            <div>{actions}</div>
            {showViewAllLink && (
              <Link
                href={href ?? routes.orgWorkers(orgId)}
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                View all workers
              </Link>
            )}
          </div>
        )}

        <div className="flex items-center gap-12">
          <div>
            <div className="text-3xl font-bold text-sky-500">{total}</div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mt-1">
              {totalLabel}
            </p>
          </div>

          <div>
            <div className="text-3xl font-bold text-emerald-500">{active}</div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mt-1">
              Active
            </p>
          </div>

          <div>
            <div className="text-3xl font-bold text-red-500">{inactive}</div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mt-1">
              Inactive
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
