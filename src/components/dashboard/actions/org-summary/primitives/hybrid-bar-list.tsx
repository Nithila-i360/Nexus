/**
 * HybridBarList — maps SiteSummary rows into HybridBarListRows, computing
 * each row's bar percentage relative to the MAX total across the whole
 * visible list. Capped at max-h-[460px] with its own scroll once the
 * list is long enough to need it (Display Limit > 5).
 */

import { HybridBarListRow } from './hybrid-bar-list-row';
import type { SiteSummary } from './types';

export interface HybridBarListProps {
  organizationId: string;
  sites: SiteSummary[];
}

export function HybridBarList({ organizationId, sites }: HybridBarListProps) {
  if (!sites.length) {
    return (
      <div className="rounded-2xl border bg-card shadow-sm">
        <p className="py-8 text-center text-sm text-muted-foreground">
          No site activity for the selected range.
        </p>
      </div>
    );
  }

  const maxTotal = Math.max(...sites.map((s) => s.total), 1);

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="max-h-[460px] overflow-y-auto">
        <div className="divide-y px-5 py-1">
          {sites.map((site) => (
            <HybridBarListRow
              key={site.siteId}
              organizationId={organizationId}
              site={site}
              percentOfMax={(site.total / maxTotal) * 100}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
