'use client';

import type { ComponentType } from 'react';
import { Loader2, PlugZap, TriangleAlert, Unplug } from 'lucide-react';

export type ConnectivityTone = 'idle' | 'connecting' | 'live' | 'error';

const ICON_TONE: Record<ConnectivityTone, string> = {
  idle: 'bg-muted/50 text-muted-foreground',
  connecting: 'bg-primary/10 text-primary',
  live: 'bg-status-success/10 text-status-success',
  error: 'bg-status-error/10 text-status-error',
};

const STATE_ICON: Record<
  ConnectivityTone,
  ComponentType<{ className?: string }>
> = {
  idle: Unplug,
  connecting: Loader2,
  live: PlugZap,
  error: TriangleAlert,
};

/** A single icon standing in for both a device's glyph and its live
 *  connectivity state — drop-in for PageTitle's `iconSlot` wherever a
 *  device or gate has a tunnel-backed status to show, instead of a static
 *  icon plus a separate online/offline dot. */
export function ConnectivityIcon({ tone }: { tone: ConnectivityTone }) {
  const Icon = STATE_ICON[tone];
  return (
    <span
      className={`flex size-11 shrink-0 items-center justify-center rounded-2xl transition-colors duration-300 ${ICON_TONE[tone]}`}
    >
      <Icon
        className={`size-5 ${tone === 'connecting' ? 'animate-spin' : ''}`}
      />
    </span>
  );
}

/** Same tones as a plain text color, for tinting an existing inline icon
 *  (e.g. the sidebar tree's device glyph) rather than swapping it for a
 *  boxed icon. */
export const CONNECTIVITY_TEXT_TONE: Record<ConnectivityTone, string> = {
  idle: 'text-muted-foreground/40',
  connecting: 'text-primary animate-pulse',
  live: 'text-status-success',
  error: 'text-status-error',
};
