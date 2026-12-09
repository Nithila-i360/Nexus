/**
 * ActionKindBadge — small shared primitive used by ActionsDataTable's Kind
 * column and TableFilterBar's Kind toggle preview.
 *
 * The one rule this component exists to enforce: NEVER remap or relabel
 * `kind`. The database's literal value is always what gets rendered —
 * 'CHECK_IN', 'CHECK_OUT', 'EMERGENCY_RELESE', 'TEMPORARY_RELESE' (both
 * misspelled "RELEASE" in the real source data, preserved as-is rather
 * than corrected).
 */

import { Badge } from '@/components/ui/badge';
import { cn } from 'cn';
import type { ActionKind } from './types';

/**
 * Color lookup for the two dominant, well-known kinds. Deliberately a
 * partial map — any kind not listed here still renders correctly via the
 * fallback below.
 */
const KIND_STYLES: Record<string, string> = {
  CHECK_IN: 'bg-status-success/10 text-status-success',
  CHECK_OUT: 'bg-status-warning/10 text-status-warning',
};

/** Neutral styling for any kind not in the map above. */
const FALLBACK_STYLE = 'bg-muted text-muted-foreground';

export interface ActionKindBadgeProps {
  kind: ActionKind;
}

export function ActionKindBadge({ kind }: ActionKindBadgeProps) {
  const style = KIND_STYLES[kind] ?? FALLBACK_STYLE;
  return (
    <Badge
      variant="outline"
      className={cn('border-transparent font-medium', style)}
    >
      {kind}
    </Badge>
  );
}
