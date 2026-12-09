import {
  Building2,
  CheckCircle2,
  CircleHelp,
  CircleSlash,
  Columns3,
  Globe,
  MapPin,
  Unplug,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from 'cn';
import type {
  ConfigSourceKind,
  FeatureState,
  HammertechStatus,
  TpcState,
} from '@/types/configuration';

/**
 * The only definitions of "enabled", "disabled", "unknown" and "where did
 * this come from" in the configuration UI.
 *
 * Every badge takes an already-resolved value from the domain layer rather
 * than a raw field, so the First Glance strip, the organisation overview and
 * the site overview cannot drift apart. The "enabled" emerald matches the
 * existing feature grid, so an enabled integration reads the same as an
 * enabled site feature.
 */

type Tone = 'on' | 'off' | 'unknown' | 'absent';

const TONE_ICON = {
  on: CheckCircle2,
  off: XCircle,
  unknown: CircleHelp,
  absent: CircleSlash,
} as const;

export function StatusBadge({
  tone,
  label,
  icon: Icon,
  className,
}: {
  tone: Tone;
  label: string;
  icon?: typeof CheckCircle2;
  className?: string;
}) {
  const Glyph = Icon ?? TONE_ICON[tone];
  return (
    <Badge
      variant={
        tone === 'on' ? 'default' : tone === 'off' ? 'secondary' : 'outline'
      }
      className={cn(
        tone === 'on' &&
          'bg-emerald-600 text-white dark:bg-emerald-700 [a]:hover:bg-emerald-700',
        // Unknown is a fault worth noticing; absent is simply a gap. Giving
        // them different weight stops "not configured" reading as an error.
        tone === 'unknown' &&
          'border-dashed border-amber-500/50 text-amber-700 dark:text-amber-500',
        tone === 'absent' && 'border-dashed text-muted-foreground',
        className,
      )}
    >
      <Glyph />
      {label}
    </Badge>
  );
}

const FEATURE_TONE: Record<FeatureState, Tone> = {
  enabled: 'on',
  disabled: 'off',
  'not-configured': 'absent',
  unknown: 'unknown',
};

const FEATURE_LABEL: Record<FeatureState, string> = {
  enabled: 'Enabled',
  disabled: 'Disabled',
  'not-configured': 'Not configured',
  unknown: 'Unknown',
};

/** Enabled / Disabled / Not configured / Unknown — four distinct states, with
 *  `unknown` never collapsed into `disabled`. */
export function FeatureBadge({
  state,
  label,
}: {
  state: FeatureState;
  label?: string;
}) {
  return (
    <StatusBadge
      tone={FEATURE_TONE[state]}
      label={label ?? FEATURE_LABEL[state]}
    />
  );
}

const SOURCE_META: Record<
  Exclude<ConfigSourceKind, 'none'>,
  { label: string; icon: typeof Globe; className: string }
> = {
  'gate-override': {
    label: 'Gate override',
    icon: Columns3,
    className: 'border-primary/50 text-primary',
  },
  gate: { label: 'Set on gate', icon: Columns3, className: 'text-foreground' },
  'site-override': {
    label: 'Site override',
    icon: MapPin,
    className: 'border-primary/50 text-primary',
  },
  site: { label: 'Set on site', icon: MapPin, className: 'text-foreground' },
  'site-inherited': {
    label: 'Inherited from site',
    icon: MapPin,
    className: 'text-muted-foreground',
  },
  organisation: {
    label: 'Organisation',
    icon: Building2,
    className: 'text-foreground',
  },
  'organisation-inherited': {
    label: 'Inherited from organisation',
    icon: Building2,
    className: 'text-muted-foreground',
  },
  'global-inherited': {
    label: 'Inherited from global',
    icon: Globe,
    className: 'text-muted-foreground',
  },
};

/** Where the effective value came from. The kind is decided by
 *  `settingSource()` in the domain layer, never here. */
export function SourceBadge({
  source,
  className,
}: {
  source: ConfigSourceKind;
  className?: string;
}) {
  if (source === 'none') return null;
  const meta = SOURCE_META[source];
  const Icon = meta.icon;
  return (
    <Badge
      variant="outline"
      className={cn('shrink-0', meta.className, className)}
    >
      <Icon />
      {meta.label}
    </Badge>
  );
}

const HAMMERTECH_LABEL: Record<HammertechStatus['state'], string> = {
  enabled: 'HammerTech enabled',
  disabled: 'HammerTech disabled',
  unknown: 'HammerTech unknown',
};

/** `unknown` is its own state on purpose: `HAMMERTECH_ENABLED` being absent is
 *  not the same claim as it being set to false. */
export function HammertechBadge({
  status,
  compact = false,
}: {
  status: HammertechStatus;
  /** Drops the "HammerTech" prefix for use inside the HammerTech card. */
  compact?: boolean;
}) {
  const tone: Tone =
    status.state === 'enabled'
      ? 'on'
      : status.state === 'disabled'
        ? 'off'
        : 'unknown';
  const label = compact
    ? status.state.charAt(0).toUpperCase() + status.state.slice(1)
    : HAMMERTECH_LABEL[status.state];
  return <StatusBadge tone={tone} label={label} />;
}

/** Shown only when the integration is enabled and the tenant is usable — see
 *  `resolveHammertech`, which withholds the tenant otherwise. */
export function HammertechTenantBadge({
  status,
}: {
  status: HammertechStatus;
}) {
  if (status.tenant.state !== 'available' || !status.tenant.value) return null;
  return (
    <Badge variant="outline" className="font-mono">
      Tenant: {status.tenant.value}
    </Badge>
  );
}

const TPC_LABEL: Record<TpcState, string> = {
  enabled: 'TPC enabled',
  disabled: 'TPC disabled',
  unlinked: 'TPC not linked',
  unknown: 'TPC unknown',
};

/** `unlinked` (the connector has no project for this scope) is distinct from
 *  `disabled` (it has one and it is switched off). */
export function TpcBadge({
  state,
  detail,
}: {
  state: TpcState;
  detail?: string;
}) {
  const tone: Tone =
    state === 'enabled'
      ? 'on'
      : state === 'disabled'
        ? 'off'
        : state === 'unlinked'
          ? 'absent'
          : 'unknown';
  return (
    <StatusBadge
      tone={tone}
      icon={state === 'unlinked' ? Unplug : undefined}
      label={detail ? `${TPC_LABEL[state]} · ${detail}` : TPC_LABEL[state]}
    />
  );
}
