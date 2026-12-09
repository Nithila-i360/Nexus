import Link from 'next/link';
import type { ComponentType, ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { CopyButton } from '@/components/composite/copy-button';
import { shortId } from '@/lib/utils';

/**
 * P1-OR5 — the First Glance panel, replacing the row of top stat cards on the
 * organisation and site pages.
 *
 * It carries the same numbers those cards did, plus the identity a support
 * agent needs to quote in a ticket and the integration badges, in one block
 * they can scan without scrolling. It adds no queries of its own: `facts` and
 * `metrics` come from data the page already loads, and `badges` is a slot the
 * page fills with a streamed server component so a slow configuration read
 * never delays the rest.
 */

export interface GlanceFact {
  label: string;
  value: ReactNode;
  /** Renders in the mono face with a copy button — for ids and codes. */
  copyable?: string;
}

export interface GlanceMetric {
  label: string;
  value: string | number;
  detail?: string;
  icon?: ComponentType<{ className?: string }>;
  href?: string;
}

function Metric({ label, value, detail, icon: Icon, href }: GlanceMetric) {
  const body = (
    <div
      className={`h-full rounded-2xl border bg-muted/20 p-3 transition-colors ${
        href ? 'group-hover:border-primary/40 group-hover:bg-muted/40' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{label}</span>
        {Icon && <Icon className="size-3.5 shrink-0 text-primary" />}
      </div>
      <div className="mt-1.5 truncate text-xl font-bold tabular-nums">
        {value}
      </div>
      {detail && (
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {detail}
        </div>
      )}
    </div>
  );

  return href ? (
    <Link href={href} className="group min-w-0">
      {body}
    </Link>
  ) : (
    <div className="min-w-0">{body}</div>
  );
}

export function FirstGlance({
  facts,
  metrics,
  badges,
}: {
  facts: GlanceFact[];
  metrics: GlanceMetric[];
  /** Integration badges. Streamed, so this may be a Suspense boundary. */
  badges?: ReactNode;
}) {
  return (
    <Card className="border shadow-sm" size="sm">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            At a glance
          </span>
          {badges}
        </div>

        {facts.length > 0 && (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="min-w-0">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {fact.label}
                </dt>
                <dd className="mt-0.5 flex items-center gap-1 text-sm">
                  {fact.copyable ? (
                    <>
                      <span
                        className="truncate font-mono text-xs"
                        title={fact.copyable}
                      >
                        {shortId(fact.copyable)}
                      </span>
                      <CopyButton
                        value={fact.copyable}
                        aria-label={`Copy ${fact.label}`}
                      />
                    </>
                  ) : (
                    <span className="truncate">{fact.value || '—'}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {metrics.length > 0 && (
          <div className="grid gap-3 border-t pt-4 grid-cols-2 lg:grid-cols-4">
            {metrics.map((metric) => (
              <Metric key={metric.label} {...metric} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
