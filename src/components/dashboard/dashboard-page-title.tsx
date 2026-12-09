import { Badge } from '@/components/ui/badge';
import type { ComponentType, ReactNode } from 'react';

export function PageTitle({
  title,
  description,
  status,
  icon: Icon,
  iconSlot,
  subtitle,
}: {
  title: string;
  description?: string | null;
  status?: boolean;
  icon?: ComponentType<{ className?: string }>;
  /** Replaces the default icon box outright — for a page whose subject has
   *  a live state to show (e.g. tunnel connectivity) instead of a static
   *  glyph. Takes precedence over `icon` when given. */
  iconSlot?: ReactNode;
  /** Rendered beside the description — for lazy-loaded context. */
  subtitle?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      {iconSlot ??
        (Icon && (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="size-5" />
          </span>
        ))}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="font-heading text-2xl font-bold">{title}</h1>
          {status !== undefined && (
            <Badge variant={status ? 'default' : 'secondary'}>
              {status ? 'Enabled' : 'Disabled'}
            </Badge>
          )}
        </div>
        {(description || subtitle) && (
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
            {description && <p>{description}</p>}
            {/* `empty:hidden` drops the dot when the subtitle renders nothing. */}
            <span
              className={
                description
                  ? 'empty:hidden before:mr-2 before:content-["·"]'
                  : 'empty:hidden'
              }
            >
              {subtitle}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
