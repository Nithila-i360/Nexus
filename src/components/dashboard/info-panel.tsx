import type { ComponentType, ReactNode } from 'react';
import { CircleX, Info, TriangleAlert } from 'lucide-react';
import { CopyButton } from '@/components/composite/copy-button';

/**
 * Shared building blocks for the detail panels on the Site page's
 * HammerTech card and the worker page's sync check: a highlighted header
 * panel, icon + title panels with a label/value grid, an id chip with a
 * copy button, an empty state and coloured notice lines.
 */

type Icon = ComponentType<{ className?: string }>;

/** A field's value, or null to hide the field. */
export type PanelField = [label: string, value: ReactNode | null];

export function PanelTitle({
  icon: Icon,
  children,
  aside,
}: {
  icon: Icon;
  children: ReactNode;
  /** Badges etc. after the title. */
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10">
        <Icon className="size-4 text-primary" />
      </span>
      <h4 className="text-sm font-semibold">{children}</h4>
      {aside}
    </div>
  );
}

/** Label/value pairs in two columns; null values are left out. */
export function FieldGrid({ fields }: { fields: PanelField[] }) {
  const shown = fields.filter(([, value]) => value !== null);
  if (!shown.length) return null;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {shown.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </dt>
          <dd className="mt-0.5 break-words text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A titled panel of fields; hidden when it has no fields and no children. */
export function InfoPanel({
  title,
  icon,
  aside,
  fields = [],
  children,
}: {
  title: string;
  icon: Icon;
  aside?: ReactNode;
  fields?: PanelField[];
  children?: ReactNode;
}) {
  if (!fields.some(([, value]) => value !== null) && !children) return null;
  return (
    <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
      <PanelTitle icon={icon} aside={aside}>
        {title}
      </PanelTitle>
      <FieldGrid fields={fields} />
      {children}
    </div>
  );
}

const NOTICE_STYLES = {
  error: { icon: CircleX, className: 'bg-rose-50 text-rose-900' },
  warning: { icon: TriangleAlert, className: 'bg-amber-50 text-amber-900' },
  info: { icon: Info, className: 'bg-sky-50 text-sky-900' },
} as const;

export function Notice({
  level,
  children,
}: {
  level: keyof typeof NOTICE_STYLES;
  children: ReactNode;
}) {
  const { icon: Icon, className } = NOTICE_STYLES[level];
  return (
    <p
      className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${className}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** The highlighted panel at the top of a section: title block + actions. */
export function HeroPanel({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-4">
      <div className="min-w-0 space-y-1.5">{children}</div>
      {actions}
    </div>
  );
}

/** An id in monospace with a copy button. */
export function IdChip({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex w-fit max-w-full items-center gap-1 rounded-md bg-muted/60 py-0.5 pr-0.5 pl-2">
      <code className="truncate font-mono text-xs">{value}</code>
      <CopyButton value={value} aria-label={`Copy ${label}`} />
    </span>
  );
}

/** A dashed placeholder with an icon, a line of text and an action. */
export function EmptyState({
  icon: Icon,
  children,
  action,
}: {
  icon: Icon;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-primary/10">
        <Icon className="size-5 text-primary" />
      </span>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}
