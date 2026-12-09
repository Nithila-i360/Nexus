'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  Search,
  Maximize2,
  Layers,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export interface FeatureSettingItem {
  key: string;
  label: string;
  enabled: boolean;
  description?: string;
  category?: string;
}

interface FeatureGridProps {
  title?: string;
  description?: string;
  features: FeatureSettingItem[];
}

export function FeatureGrid({
  title = 'Feature settings',
  description = 'Configured integration and operational capabilities.',
  features,
}: FeatureGridProps) {
  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const enabledCount = features.filter((f) => f.enabled).length;
  const disabledCount = features.length - enabledCount;
  const percentage = features.length
    ? Math.round((enabledCount / features.length) * 100)
    : 0;

  const filteredFeatures = features.filter((f) => {
    const matchesFilter =
      filter === 'all' ? true : filter === 'enabled' ? f.enabled : !f.enabled;
    const matchesSearch =
      search.trim() === '' ||
      f.label.toLowerCase().includes(search.toLowerCase()) ||
      f.key.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <Card className="border shadow-sm">
      <CardHeader className="border-b pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <SlidersHorizontal className="size-4" />
              </span>
              <CardTitle className="font-heading text-base font-semibold">
                {title}
              </CardTitle>
              <Badge
                variant="secondary"
                className="font-mono text-xs tabular-nums"
              >
                {enabledCount}/{features.length} active ({percentage}%)
              </Badge>
            </div>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border bg-muted/30 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  filter === 'all'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All ({features.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('enabled')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  filter === 'enabled'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Enabled ({enabledCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('disabled')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  filter === 'disabled'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Disabled ({disabledCount})
              </button>
            </div>

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 rounded-lg text-xs"
                  title="Expand feature specs modal"
                >
                  <Maximize2 className="size-3.5" />
                  <span className="hidden sm:inline">Details</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Layers className="size-4" />
                    </span>
                    <DialogTitle>{title} Specification</DialogTitle>
                  </div>
                  <DialogDescription>
                    Complete list of feature flags, integrations and system
                    switches.
                  </DialogDescription>
                </DialogHeader>

                <div className="relative my-2">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search features…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 text-sm"
                  />
                </div>

                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {filteredFeatures.map((f) => (
                    <div
                      key={f.key}
                      className="flex items-center justify-between rounded-xl border bg-card/60 p-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-sm text-foreground">
                          {f.label}
                        </div>
                        {f.description && (
                          <div className="text-xs text-muted-foreground">
                            {f.description}
                          </div>
                        )}
                        <div className="font-mono text-[10px] text-muted-foreground">
                          Key: {f.key}
                        </div>
                      </div>
                      <Badge
                        variant={f.enabled ? 'default' : 'secondary'}
                        className={`gap-1 px-2.5 py-1 text-xs font-semibold ${
                          f.enabled
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-700'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {f.enabled ? (
                          <>
                            <CheckCircle2 className="size-3.5" />
                            Enabled
                          </>
                        ) : (
                          <>
                            <XCircle className="size-3.5" />
                            Disabled
                          </>
                        )}
                      </Badge>
                    </div>
                  ))}
                  {!filteredFeatures.length && (
                    <div className="py-8 text-center text-sm text-muted-foreground">
                      No matching feature settings found.
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFeatures.map((item) => (
            <div
              key={item.key}
              className={`group flex items-center justify-between gap-2.5 rounded-xl border p-3 transition-all duration-200 ${
                item.enabled
                  ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50 hover:bg-emerald-500/10 dark:border-emerald-500/20 dark:bg-emerald-950/10'
                  : 'border-border/60 bg-muted/20 hover:border-border hover:bg-muted/40 opacity-75'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-lg ${
                    item.enabled
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {item.enabled ? (
                    <CheckCircle2 className="size-3.5" />
                  ) : (
                    <XCircle className="size-3.5" />
                  )}
                </span>
                <span className="truncate text-xs font-medium text-foreground">
                  {item.label}
                </span>
              </div>

              <span
                className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  item.enabled
                    ? 'bg-emerald-600 text-white dark:bg-emerald-600'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {item.enabled ? 'ON' : 'OFF'}
              </span>
            </div>
          ))}

          {!filteredFeatures.length && (
            <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
              No features match the selected filter.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
