/**
 * HybridBarListRow — one row: clickable site name + total (top),
 * horizontal progress bar (middle), muted breakdown subtext (bottom).
 * Server-renderable — the percentage is computed by the parent
 * (HybridBarList) since it needs every row's total to find the max.
 */

import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { routes } from '@/lib/routes';
import type { SiteSummary } from './types';

export interface HybridBarListRowProps {
  organizationId: string;
  site: SiteSummary;
  /** 0-100, this site's total as a percentage of the list's max total —
   *  computed by HybridBarList across the whole visible list. */
  percentOfMax: number;
}

function BreakdownStat({ label, value }: { label: string; value: number }) {
  return (
    <span>
      {label}: <span className="font-medium text-foreground/80">{value}</span>
    </span>
  );
}

export function HybridBarListRow({
  organizationId,
  site,
  percentOfMax,
}: HybridBarListRowProps) {
  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <Link
          href={routes.site(organizationId, site.siteId)}
          className="truncate font-medium text-primary hover:underline"
        >
          {site.siteName}
        </Link>
        <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
          {site.total}
        </span>
      </div>
      <Progress value={percentOfMax} className="mt-2 h-2" />
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <BreakdownStat label="Check-Ins" value={site.checkIns} />
        <span aria-hidden className="text-border">
          ·
        </span>
        <BreakdownStat label="Check-Outs" value={site.checkOuts} />
        <span aria-hidden className="text-border">
          ·
        </span>
        <BreakdownStat label="Other" value={site.other} />
      </p>
    </div>
  );
}
