import { Card } from '@/components/ui/card';
import type { MetaEntry } from '@/types/database';
import type { ComponentType } from 'react';

export function DetailCard({
  title,
  description,
  items,
}: {
  title: string;
  description?: string;
  items: Array<{ label: string; value: React.ReactNode }>;
}) {
  return (
    <Card className="border p-5 shadow-sm">
      <div className="mb-4 border-b pb-3">
        <h2 className="font-heading font-semibold">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {item.label}
            </dt>
            <dd className="mt-1 break-words text-sm">{item.value || '—'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
export function MetadataCard({
  meta,
  description,
}: {
  meta: MetaEntry[];
  description?: string;
}) {
  return meta.length ? (
    <DetailCard
      title="Metadata"
      description={description}
      items={meta.map((item) => ({ label: item.key, value: item.value }))}
    />
  ) : null;
}
export function StatCards({
  items,
}: {
  items: Array<{
    label: string;
    value: string | number;
    icon?: ComponentType<{ className?: string }>;
  }>;
}) {
  if (!items.length) return null;

  const gridClass =
    items.length === 1
      ? 'grid-cols-1'
      : items.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : items.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className={`grid gap-4 ${gridClass}`}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card
            key={item.label}
            className="border p-5 shadow-sm transition-all hover:border-primary/30"
          >
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{item.label}</span>
              {Icon && <Icon className="size-4 text-primary" />}
            </div>
            <div className="mt-3 text-2xl font-bold tabular-nums">
              {item.value}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
