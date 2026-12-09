import type { ReactNode } from 'react';
import { ClipboardCheck, Link2, SlidersHorizontal, Unlink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  EmptyState,
  FieldGrid,
  HeroPanel,
  IdChip,
  InfoPanel,
  Notice,
} from '@/components/dashboard/info-panel';
import { formatDateTime } from '@/lib/utils';
import { getSite } from '@/domain/sites';
import {
  getHammertechEnabled,
  getHammertechProject,
  getHammertechSyncHealth,
  getHammertechTenant,
  SHOW_HAMMERTECH_SYNC_HEALTH,
  type HammertechSyncHealth,
} from '@/domain/hammertech-site';
import { hammertechSiteChecks } from '@/domain/hammertech-site-checks';
import type { TpcPreStartConfig } from '@/domain/database/models/third-party-connector';
import { HammertechLiveSection } from './hammertech-live-section';

const NOT_SET = <span className="text-muted-foreground">Not set</span>;

/** A value that may be missing: booleans as Yes/No, anything else as text. */
function display(value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return NOT_SET;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Like `display`, but null (hide the field) when TPC doesn't have it:
 *  older projects lack these fields. */
const optional = (value: unknown) => (value == null ? null : display(value));

/** A group id or list of ids, shown as-is. */
// TODO: resolve group names once there's a group-by-id getter and it's
// confirmed these are dtvd_core group ids.
function groupIds(value: unknown): ReactNode {
  const ids = (Array.isArray(value) ? value : [value])
    .filter((id) => id !== null && id !== undefined && id !== '')
    .map(String);
  return ids.length ? (
    <code className="font-mono text-xs break-all">{ids.join(', ')}</code>
  ) : (
    NOT_SET
  );
}

function OnOffBadge({ on, label }: { on: boolean; label: string }) {
  return (
    <Badge
      variant="outline"
      className={
        on
          ? 'border-transparent bg-emerald-100 text-emerald-800'
          : 'border-transparent bg-slate-100 text-slate-600'
      }
    >
      {label}
    </Badge>
  );
}

function Frame({
  badges,
  children,
}: {
  badges?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="border p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b pb-3">
        <h2 className="font-heading font-semibold">HammerTech</h2>
        {badges}
      </div>
      {children}
    </Card>
  );
}

function PreStart({ config }: { config: TpcPreStartConfig }) {
  const pairs = config.applyToPairs ?? [];
  const days = config.validTill;
  const hasRejection =
    config.rejectionMessageTitle || config.rejectionMessageDescription;
  return (
    <InfoPanel
      title="Pre-start"
      icon={ClipboardCheck}
      aside={
        <OnOffBadge
          on={config.active === true}
          label={config.active ? 'Active' : 'Inactive'}
        />
      }
      fields={[
        ['Start time', display(config.processStartTime)],
        [
          'Valid for',
          typeof days === 'number'
            ? `${days} day${days === 1 ? '' : 's'}`
            : NOT_SET,
        ],
        ['Group', groupIds(config.group)],
        [
          'Exemption',
          config.exemption ? (
            <span className="flex flex-wrap items-center gap-2">
              Yes {groupIds(config.exemptionGroup)}
            </span>
          ) : (
            'No'
          ),
        ],
        // TODO: confirm with the team that an empty applyToPairs means all pairs.
        ['Applies to pairs', pairs.length ? String(pairs.length) : 'All'],
      ]}
    >
      <FieldGrid
        fields={[
          [
            'Rejection message',
            hasRejection ? (
              <span>
                <strong className="font-medium">
                  {config.rejectionMessageTitle || '—'}
                </strong>
                {config.rejectionMessageDescription &&
                  ` — ${config.rejectionMessageDescription}`}
              </span>
            ) : (
              NOT_SET
            ),
          ],
        ]}
      />
    </InfoPanel>
  );
}

function SyncHealth({ health }: { health: HammertechSyncHealth }) {
  const flag = (count: number, label: string) => (
    <span className={count > 0 ? 'font-medium text-rose-700' : undefined}>
      {count} {label}
    </span>
  );
  return (
    <span className="flex flex-wrap gap-x-2">
      <span>{health.total} HammerTech assignments</span>·
      <span>{health.active} active</span>·
      {flag(health.errored, 'failed to sync')}·
      {flag(health.notInIronGate, 'not in IronGate')}
    </span>
  );
}

const settledValue = <T,>(result: PromiseSettledResult<T>) =>
  result.status === 'fulfilled' ? result.value : undefined;

/**
 * The Site page's HammerTech card: the site's TPC project (read-only, no
 * HammerTech API call), consistency checks against the IronGate site, the
 * pre-start settings, and the on-demand "Live from HammerTech" section.
 * Always rendered, so support can see the link was checked. A failed TPC
 * read shows an error here only.
 */
export async function HammertechCard({
  orgId,
  siteId,
}: {
  orgId: string;
  siteId: string;
}) {
  const site = await getSite(orgId, siteId);
  if (!site) return null;

  let project: Awaited<ReturnType<typeof getHammertechProject>>;
  try {
    project = await getHammertechProject(siteId);
  } catch {
    return (
      <Frame>
        <Notice level="error">
          Couldn&apos;t read the HammerTech project from TPC.
        </Notice>
      </Frame>
    );
  }
  if (!project)
    return (
      <Frame>
        <EmptyState icon={Unlink}>
          This site isn&apos;t linked to HammerTech.
        </EmptyState>
      </Frame>
    );

  const [tenantRead, enabledRead, healthRead] = await Promise.allSettled([
    getHammertechTenant(orgId),
    getHammertechEnabled(orgId),
    SHOW_HAMMERTECH_SYNC_HEALTH ? getHammertechSyncHealth(siteId) : null,
  ]);
  const tenant = settledValue(tenantRead);
  const health = settledValue(healthRead);
  const checks = hammertechSiteChecks({
    project,
    site: { organization: site.organization, status: site.status },
  });
  const couldntRead = (
    <span className="text-destructive">Couldn&apos;t read</span>
  );

  return (
    <Frame
      badges={
        <>
          <OnOffBadge
            on={project.enabled === true}
            label={`Integration ${project.enabled ? 'enabled' : 'disabled'}`}
          />
          <OnOffBadge
            on={project.workerSyncEnabled === true}
            label={`Worker sync ${project.workerSyncEnabled ? 'on' : 'off'}`}
          />
        </>
      }
    >
      <div className="space-y-4">
        {checks.length > 0 && (
          <div className="space-y-2">
            {checks.map((check) => (
              <Notice key={check.message} level={check.level}>
                {check.message}
              </Notice>
            ))}
          </div>
        )}

        <HeroPanel>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            HammerTech project
          </p>
          <h3 className="text-base font-semibold">
            {project.name || 'Unnamed project'}
          </h3>
          <p className="text-xs text-muted-foreground">
            Linked to IronGate site{' '}
            <span className="font-medium text-foreground">{site.name}</span>
          </p>
          {project.ht_projectId && (
            <IdChip
              value={project.ht_projectId}
              label="HammerTech project ID"
            />
          )}
        </HeroPanel>

        <div className="grid gap-4 lg:grid-cols-2">
          <InfoPanel
            title="Link"
            icon={Link2}
            fields={[
              [
                'HammerTech tenant',
                tenantRead.status === 'rejected'
                  ? couldntRead
                  : display(tenant),
              ],
              ['Organisation', display(project.organization)],
              ['Timezone', optional(project.timezone)],
              ['Linked since', formatDateTime(project.createdAt)],
              ['Last updated', formatDateTime(project.updatedAt)],
            ]}
          />
          <InfoPanel
            title="Settings"
            icon={SlidersHorizontal}
            fields={[
              ['Consolidated check-in', optional(project.consolidate_check_in)],
              ['Worker integrity', optional(project.workerIntegrity)],
              [
                'Worker sync',
                SHOW_HAMMERTECH_SYNC_HEALTH ? (
                  health ? (
                    <SyncHealth health={health} />
                  ) : (
                    couldntRead
                  )
                ) : null,
              ],
            ]}
          />
          {project.preStartConfig && (
            <PreStart config={project.preStartConfig} />
          )}
        </div>
      </div>

      {/* Live details only call HammerTech when HAMMERTECH_ENABLED is on. */}
      {project.ht_projectId &&
        (enabledRead.status === 'fulfilled' && enabledRead.value ? (
          <HammertechLiveSection orgId={orgId} siteId={siteId} />
        ) : (
          <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
            {enabledRead.status === 'rejected'
              ? "Couldn't check whether HammerTech is enabled, so live HammerTech details are unavailable."
              : 'Live HammerTech details are off: HammerTech is not enabled for this organisation.'}
          </p>
        ))}
    </Frame>
  );
}

export function HammertechCardSkeleton() {
  return (
    <Card className="border p-5 shadow-sm">
      <Skeleton className="mb-4 h-6 w-48" />
      <Skeleton className="mb-4 h-24 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="space-y-3 rounded-xl border p-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </Card>
  );
}
