import type { ReactNode } from 'react';
import { CopyButton } from '@/components/composite/copy-button';

/** One line: label, then either a copyable value that sizes to
 *  its content (`copy`) or arbitrary `children`. */
export function InfoRow({
  label,
  copy,
  children,
}: {
  label: string;
  copy?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      {children ?? (
        <span className="inline-flex min-w-0 items-center gap-1 rounded-md bg-muted/50 py-0.5 pr-0.5 pl-2.5">
          <code className="truncate font-mono text-sm">{copy || '—'}</code>
          <CopyButton value={copy ?? ''} aria-label={`Copy ${label}`} />
        </span>
      )}
    </div>
  );
}
