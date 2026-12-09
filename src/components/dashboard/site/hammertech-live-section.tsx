'use client';

import { useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  CalendarDays,
  Clock,
  CloudDownload,
  FolderKanban,
  History,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  EmptyState,
  HeroPanel,
  IdChip,
  InfoPanel,
  Notice,
} from '@/components/dashboard/info-panel';
import { formatDateTime } from '@/lib/utils';
import {
  loadHammertechProject,
  type HammertechProjectResult,
} from '@/actions/hammertech-project';
import {
  dayName,
  displayLocalDateTime,
  displayUtcDateTime,
  formatTimeSpan,
  type DisplayDateTime,
} from '@/domain/hammertech-project-format';

type Loaded = Extract<HammertechProjectResult, { ok: true }>;

const text = (value: string | number | null | undefined): ReactNode | null =>
  value === null || value === undefined || value === '' ? null : value;

/** The value with a dotted underline and a tooltip, when there's a tip. */
function withTooltip(value: ReactNode, tip: string | null): ReactNode {
  if (!tip) return value;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-default underline decoration-muted-foreground/50 decoration-dotted underline-offset-4">
          {value}
        </span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

const dateTime = (value: DisplayDateTime | null) =>
  value ? withTooltip(value.text, value.utc) : null;

function SiteHours({ timing }: { timing: Loaded['project']['siteTiming'] }) {
  return (
    <div className="mt-4">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Clock className="size-3.5" />
        Site hours
      </p>
      <ul className="divide-y rounded-lg border bg-background text-sm">
        {timing.map((row, i) => (
          <li key={i} className="flex justify-between gap-4 px-3 py-1.5">
            <span>{dayName(row.dayOfWeek)}</span>
            <span className="tabular-nums text-muted-foreground">
              {formatTimeSpan(row.startTime) ?? '—'} –{' '}
              {formatTimeSpan(row.endTime) ?? '—'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectHeader({
  loaded,
  refreshing,
  onRefresh,
}: {
  loaded: Loaded;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { project, tpc } = loaded;
  return (
    <HeroPanel
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-base font-semibold">
          {project.name ?? 'Unnamed project'}
        </h4>
        {project.isArchived ? (
          <Badge
            variant="outline"
            className="border-transparent bg-amber-100 text-amber-800"
          >
            Archived
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="border-transparent bg-emerald-100 text-emerald-800"
          >
            Active
          </Badge>
        )}
      </div>
      {tpc.name && tpc.name !== project.name && (
        <p className="text-xs text-muted-foreground">
          Named <span className="font-medium">{tpc.name}</span> in TPC
        </p>
      )}
      <IdChip value={project.projectId} label="HammerTech project ID" />
      <p className="text-xs text-muted-foreground">
        Fetched from HammerTech at {formatDateTime(loaded.fetchedAt)}
        {loaded.cached && ' (cached)'}
      </p>
    </HeroPanel>
  );
}

function ProjectDetails({ loaded }: { loaded: Loaded }) {
  const { project, tpc } = loaded;
  const zones = [project.timeZoneStringIana, tpc.timezone];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InfoPanel
        title="Project"
        icon={FolderKanban}
        fields={[
          ['Client', text(project.clientName)],
          ['Internal identifier', text(project.internalIdentifier)],
          ['Region', text(project.regionString ?? project.regionId)],
          // Text only: never a link to a URL taken from the API.
          ['Domain', text(project.domain)],
        ]}
      />
      <InfoPanel
        title="Location"
        icon={MapPin}
        fields={[
          ['Address', text(project.siteAddress)],
          ['State', text(project.state)],
          ['Country', text(project.country)],
          [
            'Timezone',
            project.timeZoneStringIana
              ? withTooltip(project.timeZoneStringIana, project.timeZoneString)
              : text(project.timeZoneString),
          ],
        ]}
      />
      <InfoPanel
        title="Schedule"
        icon={CalendarDays}
        fields={[
          [
            'Expected start',
            dateTime(displayLocalDateTime(project.expectedStartDate, zones)),
          ],
          [
            'Expected end',
            dateTime(displayLocalDateTime(project.expectedEndDate, zones)),
          ],
        ]}
      >
        {project.siteTiming.length > 0 && (
          <SiteHours timing={project.siteTiming} />
        )}
      </InfoPanel>
      <InfoPanel
        title="Record"
        icon={History}
        fields={[
          ['Created', dateTime(displayUtcDateTime(project.createdDate, zones))],
          [
            'Last modified',
            dateTime(displayUtcDateTime(project.lastModifiedDate, zones)),
          ],
          [
            'Archived',
            dateTime(displayUtcDateTime(project.archivedDate, zones)),
          ],
        ]}
      />
    </div>
  );
}

function LoadingPanels() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border p-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/**
 * "Live from HammerTech": the site's HammerTech project, fetched on demand
 * through a server action (cached there for five minutes; Refresh bypasses
 * the cache). Errors stay inside this section.
 */
export function HammertechLiveSection({
  orgId,
  siteId,
}: {
  orgId: string;
  siteId: string;
}) {
  // The last successful load stays on screen while refreshing, and when a
  // refresh fails (the error shows above it).
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const load = useMutation({
    mutationFn: (forceRefresh: boolean) =>
      loadHammertechProject(orgId, siteId, { forceRefresh }),
    onSuccess: (result) => {
      if (result.ok) setLoaded(result);
    },
  });
  const error =
    load.data && !load.data.ok
      ? load.data.message
      : load.isError
        ? "Couldn't load the HammerTech project. Try again."
        : null;

  return (
    <section className="mt-5 space-y-4 border-t pt-4">
      <h3 className="text-sm font-semibold">Live from HammerTech</h3>

      {!loaded && !load.isPending && (
        <EmptyState
          icon={CloudDownload}
          action={
            <Button size="sm" onClick={() => load.mutate(false)}>
              {error ? 'Try again' : 'Load HammerTech details'}
            </Button>
          }
        >
          See this project as HammerTech has it now: location, schedule and site
          hours.
        </EmptyState>
      )}

      {error && <Notice level="error">{error}</Notice>}

      {!loaded && load.isPending && <LoadingPanels />}

      {loaded && (
        <>
          <ProjectHeader
            loaded={loaded}
            refreshing={load.isPending}
            onRefresh={() => load.mutate(true)}
          />
          {loaded.checks.length > 0 && (
            <div className="space-y-2">
              {loaded.checks.map((check) => (
                <Notice key={check.message} level={check.level}>
                  {check.message}
                </Notice>
              ))}
            </div>
          )}
          <ProjectDetails loaded={loaded} />
        </>
      )}
    </section>
  );
}
