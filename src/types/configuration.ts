/**
 * Serializable configuration-service contract handed to Server Components and
 * the browser. Mongoose documents never cross this line, and neither do
 * secure values — see `src/domain/configuration/resolve.ts`.
 */

/** The segments of a row's `scopePath`: none, organization, site, gate. */
export type ConfigScopeLevel = 'global' | 'organization' | 'site' | 'gate';

/** How the always-stringly-typed `value` is read back. */
export type ConfigValueKind = 'boolean' | 'text' | 'url' | 'timestamp';

export type ConfigGroup =
  'hammertech' | 'sync' | 'checkin' | 'access' | 'regional';

/**
 * How prominently a key is shown.
 *
 * - `integration` — already summarised by an integration card, so the setting
 *   lists skip it rather than saying the same thing twice.
 * - `primary` — an operational feature flag worth a support agent's first look.
 * - `advanced` — endpoints, region codes and diagnostics: real, but noise in
 *   an overview. Only the collapsed advanced section shows these.
 */
export type ConfigTier = 'integration' | 'primary' | 'advanced';

/**
 * Status of one feature setting, kept distinct from an integration's own
 * on/off state.
 *
 * `not-configured` (no record applies at any scope) and `unknown` (a record
 * exists but its value cannot be read, or the database could not be reached)
 * are deliberately separate: one is a gap, the other is a fault.
 */
export type FeatureState =
  'enabled' | 'disabled' | 'not-configured' | 'unknown';

/**
 * Where an effective value came from, already decided against the page's own
 * scope. Components render the label for this; they never re-derive
 * precedence themselves.
 */
export type ConfigSourceKind =
  | 'gate-override'
  | 'gate'
  | 'site-override'
  | 'site'
  | 'site-inherited'
  | 'organisation'
  | 'organisation-inherited'
  | 'global-inherited'
  | 'none';

export interface ConfigScopeValue {
  scope: ConfigScopeLevel;
  /** Already trimmed, sanitised and length-capped. Never a secret. */
  value: string;
  /** Parsed boolean for `kind === 'boolean'`; `null` when the stored text is
   *  not a value we recognise as a boolean. */
  boolean: boolean | null;
  /** False when the stored text does not parse as the declared `kind`. */
  valid: boolean;
  /** ISO string, or null when the record carried no timestamp. */
  updatedAt: string | null;
  /** The record's `validity` duration, surfaced as a cache-TTL hint. */
  validity: string | null;
  /** More than one record shares this exact key + scope; the most recently
   *  updated one is the value shown here. */
  records: number;
}

export interface ConfigSetting {
  /** The configuration service's own key, kept for support and diagnostics. */
  key: string;
  label: string;
  description: string;
  kind: ConfigValueKind;
  group: ConfigGroup;
  tier: ConfigTier;
  /** Every scope that defines this key, deepest first (site → org → global). */
  scopes: ConfigScopeValue[];
  /** The deepest scope that has a record: the value that actually applies. */
  effective: ConfigScopeValue | null;
  state: 'resolved' | 'invalid' | 'missing';
  /** Set when this repository cannot corroborate what the key does, so the
   *  label is descriptive only. */
  note: string | null;
}

export interface ConfigRestriction {
  label: string;
  /** Null when the key name itself is withheld (uncatalogued credentials — a
   *  key name such as `HAMMERTECH_TOKEN_<tenant>` leaks its subject). */
  key: string | null;
  scopes: ConfigScopeLevel[];
}

/** Org-page only: proof that an organisation-level value does not
 *  automatically apply to every site. */
export interface SiteOverrideSummary {
  key: string;
  label: string;
  /** Number of sites under this organisation that define the key themselves. */
  sites: number;
  /** The distinct values those sites set, for a one-glance "do they agree?". */
  values: string[];
}

export interface HammertechTenant {
  /** `hidden` = withheld because the integration is explicitly disabled. */
  state: 'available' | 'missing' | 'invalid' | 'hidden';
  value: string | null;
  /** Which scope level holds the value. */
  scope: ConfigScopeLevel | null;
  /** The same fact as `scope`, already turned into the label the UI shows —
   *  including whether a site value is displacing an organisation one, which
   *  `scope` alone cannot express. */
  source: ConfigSourceKind;
}

/** A feature the integration card reports alongside the integration itself. */
export interface HammertechFeature {
  state: FeatureState;
  /** Display source, resolved against the page's own scope; `none` when
   *  nothing applies or the value could not be read. */
  source: ConfigSourceKind;
}

export interface HammertechStatus {
  /** `unknown` = `HAMMERTECH_ENABLED` is absent or unparseable at every
   *  applicable scope. Deliberately not collapsed into `disabled`. */
  state: 'enabled' | 'disabled' | 'unknown';
  /** Which scope decided `state`; null when it could not be decided. */
  scope: ConfigScopeLevel | null;
  /** How that scope is labelled on the page showing it. */
  source: ConfigSourceKind;
  tenant: HammertechTenant;
  /** Resolved `HT_PRESTART_ENABLED`. */
  prestart: HammertechFeature;
}

export type TpcState = 'enabled' | 'disabled' | 'unlinked' | 'unknown';

export interface TpcSiteStatus {
  state: TpcState;
  /** HammerTech project name as recorded by the connector. */
  projectName: string | null;
  /** HammerTech project id — an identifier, not a credential. */
  projectId: string | null;
  workerSyncEnabled: boolean | null;
  prestartActive: boolean | null;
}

export interface TpcOrgStatus {
  state: TpcState;
  /** Sites under this organisation that have a connector project at all. */
  linkedSites: number;
  /** Of those, the ones whose project is enabled. */
  enabledSites: number;
}

export interface ConfigurationSnapshot {
  /** `error` = the configuration database could not be read; every other
   *  field is empty and the panel renders its error state. */
  status: 'ok' | 'error';
  level: 'organization' | 'site' | 'gate';
  organizationId: string;
  siteId: string | null;
  gateId: string | null;
  settings: ConfigSetting[];
  restricted: ConfigRestriction[];
  /** Keys present for this scope that the catalogue does not cover. Names
   *  only — values are never read for an uncatalogued key. */
  unknownKeys: string[];
  hammertech: HammertechStatus;
  /** Populated on the organisation level only. */
  siteOverrides: SiteOverrideSummary[];
  /** No configuration record exists at any applicable scope. */
  empty: boolean;
}
