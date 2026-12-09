import { AlertTriangle, Info, Plug, Settings2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { overviewSettings, panelState } from '@/domain/configuration/resolve';
import {
  HammertechCard,
  OrgConnectorCard,
  SiteConnectorCard,
} from './integration-cards';
import { SettingList } from './setting-list';
import { AdvancedConfigurationDetails } from './advanced-details';
import type {
  ConfigurationSnapshot,
  TpcOrgStatus,
  TpcSiteStatus,
} from '@/types/configuration';

/**
 * The two configuration views. They share a shell and a resolver but answer
 * different questions, which is the point — an organisation page and a site
 * page used to render the same inspector.
 *
 * - **Organisation**: which integrations this organisation has, and the
 *   handful of settings it sets for itself. Site-specific detail belongs on
 *   a site.
 * - **Site**: what actually applies *here*, with every value labelled as a
 *   site override, inherited from the organisation, or inherited from global.
 *
 * Both are presentational. The scope precedence behind every badge is decided
 * in `src/domain/configuration/resolve.ts`; nothing in this file walks
 * `scopes` or compares scope levels.
 */

function Shell({
  title,
  description,
  scopeLabel,
  children,
}: {
  title: string;
  description: string;
  scopeLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border shadow-sm">
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Settings2 className="size-4" />
          </span>
          <CardTitle className="font-heading text-base font-semibold">
            {title}
          </CardTitle>
          <Badge variant="outline">{scopeLabel}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** A failed read and an empty scope are different things and say so. */
function UnavailableState({ snapshot }: { snapshot: ConfigurationSnapshot }) {
  const state = panelState(snapshot);
  if (state === 'ready') return null;

  return state === 'error' ? (
    <Alert variant="destructive">
      <AlertTriangle />
      <AlertTitle>Configuration unavailable</AlertTitle>
      <AlertDescription>
        The configuration database could not be read, so integration status here
        is unknown rather than off. The rest of this page is unaffected.
      </AlertDescription>
    </Alert>
  ) : (
    <Alert>
      <Info />
      <AlertTitle>No configuration records</AlertTitle>
      <AlertDescription>
        The configuration service holds nothing for this {snapshot.level} and
        nothing it inherits, and no global defaults apply.
      </AlertDescription>
    </Alert>
  );
}

function SettingsBlock({
  snapshot,
  heading,
  emptyText,
}: {
  snapshot: ConfigurationSnapshot;
  heading: string;
  emptyText: string;
}) {
  // Only settings that actually resolve to a value — the resolver drops keys
  // with no record anywhere, so there is no wall of "Not configured" rows.
  const settings = overviewSettings(snapshot);

  return (
    <section className="space-y-1">
      <h3 className="font-heading text-sm font-semibold">{heading}</h3>
      {settings.length ? (
        <SettingList settings={settings} level={snapshot.level} />
      ) : (
        <p className="py-2 text-xs text-muted-foreground">{emptyText}</p>
      )}
    </section>
  );
}

/** Organisation view — a compact integration overview, not a key inspector. */
export function OrganisationConfigurationPanel({
  snapshot,
  tpc,
}: {
  snapshot: ConfigurationSnapshot;
  tpc: TpcOrgStatus;
}) {
  const ready = panelState(snapshot) === 'ready';

  return (
    <Shell
      title="Integrations & Configuration"
      scopeLabel="Organisation"
      description="Integrations configured for this organisation. Sites can override these — open a site to see what applies there."
    >
      <UnavailableState snapshot={snapshot} />

      <div className="grid gap-3 lg:grid-cols-2">
        <HammertechCard status={snapshot.hammertech} level="organization" />
        <OrgConnectorCard tpc={tpc} />
      </div>

      {ready && (
        <SettingsBlock
          snapshot={snapshot}
          heading="Organisation settings"
          emptyText="This organisation sets no feature flags of its own; sites use global defaults or their own values."
        />
      )}

      <AdvancedConfigurationDetails snapshot={snapshot} />
    </Shell>
  );
}

/** Site view — the effective configuration for this site, sources shown. */
export function SiteConfigurationPanel({
  snapshot,
  tpc,
}: {
  snapshot: ConfigurationSnapshot;
  tpc: TpcSiteStatus;
}) {
  const ready = panelState(snapshot) === 'ready';
  const overrides = snapshot.settings.filter(
    (setting) => setting.effective?.scope === 'site',
  ).length;

  return (
    <Shell
      title="Site configuration"
      scopeLabel="Effective for this site"
      description="What applies to this site, including values inherited from the organisation. Each value shows where it comes from."
    >
      <UnavailableState snapshot={snapshot} />

      <div className="grid gap-3 lg:grid-cols-2">
        <HammertechCard status={snapshot.hammertech} level="site" />
        <SiteConnectorCard tpc={tpc} />
      </div>

      {ready && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="tabular-nums">
              {overrides} site {overrides === 1 ? 'override' : 'overrides'}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Everything else is inherited from the organisation or global
              scope.
            </span>
          </div>
          <SettingsBlock
            snapshot={snapshot}
            heading="Effective settings"
            emptyText="No feature flags resolve for this site."
          />
        </>
      )}

      <AdvancedConfigurationDetails snapshot={snapshot} />
    </Shell>
  );
}

/**
 * Gate view: the effective configuration for this gate. Gates have no
 * integrations of their own, so there are no integration cards, only the
 * settings, each labelled as set on the gate or inherited from the site,
 * organisation or global scope.
 */
export function GateConfigurationPanel({
  snapshot,
}: {
  snapshot: ConfigurationSnapshot;
}) {
  const ready = panelState(snapshot) === 'ready';
  const overrides = snapshot.settings.filter(
    (setting) => setting.effective?.scope === 'gate',
  ).length;

  return (
    <Shell
      title="Gate configuration"
      scopeLabel="Effective for this gate"
      description="What applies to this gate, including values inherited from its site and organisation. Each value shows where it comes from."
    >
      <UnavailableState snapshot={snapshot} />

      {ready && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="tabular-nums">
              {overrides} gate {overrides === 1 ? 'override' : 'overrides'}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Everything else is inherited from the site, organisation or global
              scope.
            </span>
          </div>
          <SettingsBlock
            snapshot={snapshot}
            heading="Effective settings"
            emptyText="No feature flags resolve for this gate."
          />
        </>
      )}

      <AdvancedConfigurationDetails snapshot={snapshot} />
    </Shell>
  );
}

/** Streamed fallback — matches the panels' shape so the page does not jump. */
export function ConfigurationPanelSkeleton({
  title = 'Integrations & Configuration',
}: {
  title?: string;
}) {
  return (
    <Card className="border shadow-sm">
      <CardHeader className="border-b">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Plug className="size-4" />
          </span>
          <CardTitle className="font-heading text-base font-semibold">
            {title}
          </CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">Reading configuration…</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <div
            className="h-36 animate-pulse rounded-2xl bg-muted"
            aria-hidden
          />
          <div
            className="h-36 animate-pulse rounded-2xl bg-muted"
            aria-hidden
          />
        </div>
      </CardContent>
    </Card>
  );
}
