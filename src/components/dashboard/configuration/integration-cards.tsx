import { Plug, Puzzle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  FeatureBadge,
  HammertechBadge,
  SourceBadge,
  TpcBadge,
} from './status-badges';
import type {
  ConfigScopeLevel,
  ConfigurationSnapshot,
  HammertechStatus,
  TpcOrgStatus,
  TpcSiteStatus,
} from '@/types/configuration';

/**
 * The compact integration summaries that are now the *primary* content of
 * both configuration views.
 *
 * A support agent's first question is "is this integration on, and against
 * which tenant" — these answer it in one card each, instead of making them
 * read a key list. The detail rows below each card are a short, fixed set;
 * everything else lives in the collapsed advanced section.
 *
 * Nothing here queries anything: both cards take resolved contracts.
 */

const SCOPE_WORD: Record<ConfigScopeLevel, string> = {
  gate: 'gate',
  site: 'site',
  organization: 'organisation',
  global: 'global',
};

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="flex flex-wrap items-center gap-2">{children}</span>
    </div>
  );
}

function IntegrationCard({
  title,
  icon: Icon,
  status,
  children,
}: {
  title: string;
  icon: typeof Plug;
  status: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-3.5" />
        </span>
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {status}
        </span>
      </div>
      <div className="mt-2 divide-y">{children}</div>
    </section>
  );
}

/**
 * P1-OR3 / P1-OR4 — HammerTech.
 *
 * Tenant visibility follows the resolver exactly: shown when the integration
 * resolves to enabled and the identifier is valid; a one-line warning when it
 * is enabled but the tenant is missing or unusable; withheld entirely when
 * the integration is disabled or its status is unknown, so a tenant is never
 * presented as if an integration were live.
 */
export function HammertechCard({
  status,
  level,
}: {
  status: HammertechStatus;
  level: ConfigurationSnapshot['level'];
}) {
  const { tenant, prestart } = status;
  const scopeWord = status.scope ? SCOPE_WORD[status.scope] : null;

  return (
    <IntegrationCard
      title="HammerTech"
      icon={Puzzle}
      status={
        <>
          <HammertechBadge status={status} compact />
          {/* The enablement decision and where it was taken, together — the
              two things an agent checks first. */}
          <SourceBadge source={status.source} />
        </>
      }
    >
      <Row label="Tenant">
        {tenant.state === 'available' && tenant.value ? (
          <>
            <Badge variant="outline" className="font-mono">
              {tenant.value}
            </Badge>
            <SourceBadge source={tenant.source} />
          </>
        ) : tenant.state === 'invalid' ? (
          <FeatureBadge state="unknown" label="Invalid value" />
        ) : (
          <FeatureBadge state="not-configured" />
        )}
      </Row>

      <Row label="Pre-start">
        <FeatureBadge state={prestart.state} />
        <SourceBadge source={prestart.source} />
      </Row>

      {/* One short explanation, only when the state needs one. No stacked
          warning boxes. */}
      {status.state === 'unknown' && (
        <p className="pt-2 text-xs text-muted-foreground">
          No readable HAMMERTECH_ENABLED record applies to this{' '}
          {level === 'site' ? 'site' : 'organisation'} — that is not the same as
          the integration being switched off.
        </p>
      )}
      {status.state === 'disabled' && (
        <p className="pt-2 text-xs text-muted-foreground">
          Switched off at {scopeWord} scope. The tenant identifier is withheld
          while the integration is disabled.
        </p>
      )}
      {status.state === 'enabled' && tenant.state === 'missing' && (
        <p className="pt-2 text-xs text-amber-700 dark:text-amber-500">
          Enabled at {scopeWord} scope, but no HAMMERTECH_TENANT value applies
          here.
        </p>
      )}
      {status.state === 'enabled' && tenant.state === 'invalid' && (
        <p className="pt-2 text-xs text-amber-700 dark:text-amber-500">
          A HAMMERTECH_TENANT record exists but its value is not a usable tenant
          identifier, so it is not shown.
        </p>
      )}
    </IntegrationCard>
  );
}

/**
 * P1-OR1 — the third-party connector, sourced only from
 * `dtvd_third_party_connector`. No configuration key is used to infer it.
 */
export function SiteConnectorCard({ tpc }: { tpc: TpcSiteStatus }) {
  return (
    <IntegrationCard
      title="Third-party connector"
      icon={Plug}
      status={<TpcBadge state={tpc.state} />}
    >
      <Row label="Project">
        {tpc.projectName ? (
          <span className="truncate text-xs">{tpc.projectName}</span>
        ) : (
          <FeatureBadge
            state={tpc.state === 'unknown' ? 'unknown' : 'not-configured'}
            label={tpc.state === 'unknown' ? 'Unavailable' : 'No project'}
          />
        )}
        {tpc.projectId && (
          <code className="font-mono text-[10px] text-muted-foreground">
            {tpc.projectId}
          </code>
        )}
      </Row>
      {tpc.workerSyncEnabled !== null && (
        <Row label="Worker sync">
          <FeatureBadge
            state={tpc.workerSyncEnabled ? 'enabled' : 'disabled'}
          />
        </Row>
      )}
      {tpc.prestartActive !== null && (
        <Row label="Connector pre-start">
          <FeatureBadge state={tpc.prestartActive ? 'enabled' : 'disabled'} />
        </Row>
      )}
      {tpc.state === 'unlinked' && (
        <p className="pt-2 text-xs text-muted-foreground">
          The connector has no project for this site. Other sites in the
          organisation may still be linked.
        </p>
      )}
      {tpc.state === 'unknown' && (
        <p className="pt-2 text-xs text-muted-foreground">
          The connector database could not be read, so its status for this site
          is unavailable.
        </p>
      )}
    </IntegrationCard>
  );
}

export function OrgConnectorCard({ tpc }: { tpc: TpcOrgStatus }) {
  return (
    <IntegrationCard
      title="Third-party connector"
      icon={Plug}
      status={
        <TpcBadge
          state={tpc.state}
          detail={
            tpc.linkedSites
              ? `${tpc.enabledSites}/${tpc.linkedSites} sites`
              : undefined
          }
        />
      }
    >
      <Row label="Linked sites">
        {tpc.state === 'unknown' ? (
          <FeatureBadge state="unknown" label="Unavailable" />
        ) : (
          <Badge variant="outline" className="tabular-nums">
            {tpc.linkedSites}
          </Badge>
        )}
      </Row>
      {tpc.linkedSites > 0 && (
        <Row label="Enabled projects">
          <Badge variant="outline" className="tabular-nums">
            {tpc.enabledSites} of {tpc.linkedSites}
          </Badge>
        </Row>
      )}
      {tpc.state === 'unlinked' && (
        <p className="pt-2 text-xs text-muted-foreground">
          No connector project exists for any site in this organisation.
        </p>
      )}
      {tpc.linkedSites > 0 && (
        <p className="pt-2 text-xs text-muted-foreground">
          Linkage is per site — open a site below to see its own project.
        </p>
      )}
    </IntegrationCard>
  );
}
