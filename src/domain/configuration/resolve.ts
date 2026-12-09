import type {
  ConfigGroup,
  ConfigRestriction,
  ConfigScopeLevel,
  ConfigScopeValue,
  ConfigSetting,
  ConfigSourceKind,
  ConfigTier,
  ConfigurationSnapshot,
  ConfigValueKind,
  FeatureState,
  HammertechFeature,
  HammertechStatus,
  HammertechTenant,
} from '@/types/configuration';

/**
 * Pure configuration resolution: catalogue, secret filtering, value parsing
 * and scope precedence. No Mongoose, no `server-only`, no I/O — the database
 * read lives in `./queries.ts` and hands its rows here, so every rule below
 * is unit-testable (`./resolve.test.ts`).
 *
 * Everything the browser ever sees about the configuration service is built
 * in this file. A record that does not make it through here does not exist as
 * far as the UI is concerned.
 */

/** The one row shape this module accepts, already projected by the reader. */
export interface RawConfigRecord {
  key?: string | null;
  value?: string | null;
  /** `""` global, `organization:<id>`, `…/site:<id>`, `…/site:<id>/gate:<id>`. */
  scopePath?: string | null;
  isSecure?: boolean | null;
  validity?: string | null;
  updatedAt?: Date | string | null;
  createdAt?: Date | string | null;
}

interface CatalogueEntry {
  label: string;
  description: string;
  kind: ConfigValueKind;
  group: ConfigGroup;
  /** How prominently the key is shown — see `ConfigTier`. */
  tier: ConfigTier;
  /** Withheld: a credential, token or login identifier. Never gets a value. */
  restricted?: true;
  /** Shown when this repository cannot corroborate the key's meaning. */
  note?: string;
}

/**
 * Every key observed in igs-qa on 2026-10-18, plus the labels the UI shows.
 *
 * The configuration service itself lives outside this repository, so these
 * labels are **descriptive**, derived from the key name and from the matching
 * site-document fields in `dtvd_core` (`CHECKSIGNINBLOCKED` ↔
 * `checkisSignInBlocked`, `CHECKIN_CONSOLIDATION` ↔ `consolidate_check_in`).
 * The raw key is rendered next to every row so a support agent always has the
 * authoritative name. Where even the key name leaves the meaning open, the
 * entry carries a `note` that the UI surfaces verbatim.
 *
 * Record counts are deliberately absent: the export that seeded this list is
 * a snapshot, and the panel counts whatever the database actually returns.
 */
const CATALOGUE: Record<string, CatalogueEntry> = {
  HAMMERTECH_ENABLED: {
    label: 'HammerTech integration',
    description: 'Whether the HammerTech integration runs for this scope.',
    kind: 'boolean',
    group: 'hammertech',
    tier: 'integration',
  },
  HAMMERTECH_TENANT: {
    label: 'HammerTech tenant',
    description: 'Tenant the integration authenticates against.',
    kind: 'text',
    group: 'hammertech',
    tier: 'integration',
  },
  HAMMERTECHTENANT: {
    label: 'HammerTech tenant (alternate key)',
    description: 'A separate key from HAMMERTECH_TENANT.',
    kind: 'text',
    group: 'hammertech',
    tier: 'advanced',
    note: 'Distinct key from HAMMERTECH_TENANT. No consumer of this spelling could be identified from this repository, so it is shown for diagnostics only and never used as the integration tenant.',
  },
  HT_PRESTART_ENABLED: {
    label: 'HammerTech pre-start',
    description: 'Whether pre-start sign-in checks run for this scope.',
    kind: 'boolean',
    group: 'hammertech',
    tier: 'integration',
  },
  HT_LAST_PRESTART_RUNTIME: {
    label: 'Last pre-start run',
    description:
      'Timestamp the pre-start job last recorded. Site-scoped in practice.',
    kind: 'timestamp',
    group: 'hammertech',
    tier: 'advanced',
  },
  HT_SYNC_AUTO_SIGNOUT: {
    label: 'Auto sign-out on sync',
    description: 'Whether a HammerTech sync may sign workers out.',
    kind: 'boolean',
    group: 'hammertech',
    tier: 'primary',
  },
  HAMMERTECH_URL: {
    label: 'HammerTech API endpoint',
    description: 'Base URL the integration calls.',
    kind: 'url',
    group: 'hammertech',
    tier: 'advanced',
  },
  HAMMERTECH_AUTH_URL: {
    label: 'HammerTech auth endpoint',
    description: 'URL the integration requests its token from.',
    kind: 'url',
    group: 'hammertech',
    tier: 'advanced',
  },
  HAMMERTECH_EMAIL: {
    label: 'HammerTech service account',
    description: 'Service-account login used to authenticate.',
    kind: 'text',
    group: 'hammertech',
    tier: 'advanced',
    restricted: true,
  },
  HAMMERTECH_PASSWORD: {
    label: 'HammerTech service password',
    description: 'Service-account password.',
    kind: 'text',
    group: 'hammertech',
    tier: 'advanced',
    restricted: true,
  },
  SYNCACCESSFOBS: {
    label: 'Access fob sync',
    description: 'Whether access fobs are synchronised for this scope.',
    kind: 'boolean',
    group: 'sync',
    tier: 'primary',
  },
  SYNCPROFILEPICTURE: {
    label: 'Profile photo sync',
    description: 'Whether worker profile photos are synchronised.',
    kind: 'boolean',
    group: 'sync',
    tier: 'primary',
  },
  SYNC_ACTION_ORDER: {
    label: 'Ordered action sync',
    description: 'Whether actions are replayed in recorded order.',
    kind: 'boolean',
    group: 'sync',
    tier: 'advanced',
  },
  CHECKIN_FILTER: {
    label: 'Check-in filtering',
    description: 'Whether check-in events are filtered before processing.',
    kind: 'boolean',
    group: 'checkin',
    tier: 'primary',
  },
  CHECKIN_CONSOLIDATION: {
    label: 'Check-in consolidation',
    description:
      'Combines multi-gate entries into one session. Matches the site document’s consolidate_check_in flag.',
    kind: 'boolean',
    group: 'checkin',
    tier: 'primary',
  },
  CHECKSIGNINBLOCKED: {
    label: 'Block sign-in when flagged',
    description:
      'Refuses check-in for a flagged worker. Matches the site document’s checkisSignInBlocked flag.',
    kind: 'boolean',
    group: 'checkin',
    tier: 'primary',
  },
  ACCESS_METHOD: {
    label: 'Access method',
    description: 'Identifier the access decision is made on.',
    kind: 'text',
    group: 'access',
    tier: 'primary',
    note: 'Not a boolean — an enumerated value owned by the configuration service.',
  },
  AUTOMATIC_BADGE_TYPE_FIND: {
    label: 'Automatic badge type detection',
    description: 'Whether badge type is detected rather than configured.',
    kind: 'boolean',
    group: 'access',
    tier: 'primary',
  },
  REGION: {
    label: 'Service region',
    description: 'Region the backing services run in.',
    kind: 'text',
    group: 'regional',
    tier: 'advanced',
  },
  COUNTRYSHORTCODE: {
    label: 'Country code',
    description: 'ISO country short code for this scope.',
    kind: 'text',
    group: 'regional',
    tier: 'advanced',
  },
};

/**
 * Keys whose value is withheld regardless of `isSecure`.
 *
 * `isSecure` alone is not enough: in igs-qa, `HAMMERTECH_PASSWORD` is stored
 * with `isSecure: false` while only `HAMMERTECH_TOKEN_irongate` sets the flag.
 * Both are filtered here, and so is any future key that merely *looks* like a
 * credential, because an uncatalogued key never gets its value read at all.
 */
const CREDENTIAL_PATTERN =
  /PASSWORD|PASSWD|SECRET|TOKEN|CREDENTIAL|APIKEY|API_KEY|PRIVATE|SIGNING|EMAIL|USERNAME/i;

/** Display order of the groups within the panel. */
const GROUP_ORDER: ConfigGroup[] = [
  'hammertech',
  'sync',
  'checkin',
  'access',
  'regional',
];

const GROUP_RANK = new Map(GROUP_ORDER.map((group, index) => [group, index]));

/** Deepest first — the order the UI lists scopes in and precedence resolves. */
const SCOPE_PRECEDENCE: ConfigScopeLevel[] = [
  'gate',
  'site',
  'organization',
  'global',
];

/** Long enough for a URL, short enough that no blob reaches the browser. */
const MAX_VALUE_LENGTH = 200;

const TRUE_TEXT = new Set(['true', '1', 'yes', 'y', 'on', 'enabled']);
const FALSE_TEXT = new Set(['false', '0', 'no', 'n', 'off', 'disabled']);

/** A tenant identifier the UI is willing to print: a slug, nothing else. */
const TENANT_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

/**
 * The `scopePath` of every scope a page resolves against, shallowest first.
 * Organisation, site and gate pages all go through this, so they cannot
 * disagree about what a path looks like. A gate needs its site; a gate id
 * without one is ignored.
 */
export function scopePaths(
  organizationId: string,
  siteId?: string | null,
  gateId?: string | null,
): { scope: ConfigScopeLevel; path: string }[] {
  const organization = `organization:${organizationId}`;
  const site = `${organization}/site:${siteId}`;
  return [
    { scope: 'global', path: '' },
    { scope: 'organization', path: organization },
    ...(siteId ? [{ scope: 'site' as const, path: site }] : []),
    ...(siteId && gateId
      ? [{ scope: 'gate' as const, path: `${site}/gate:${gateId}` }]
      : []),
  ];
}

/** The deepest scope a page resolves, i.e. the one it is *about*. */
function levelOf(
  siteId?: string | null,
  gateId?: string | null,
): ConfigurationSnapshot['level'] {
  return siteId ? (gateId ? 'gate' : 'site') : 'organization';
}

export function parseBoolean(raw: string): boolean | null {
  const text = raw.trim().toLowerCase();
  if (TRUE_TEXT.has(text)) return true;
  if (FALSE_TEXT.has(text)) return false;
  return null;
}

/** Strips control characters and caps length. Applied to every displayed
 *  value, whatever its kind. */
function sanitiseText(raw: string) {
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, MAX_VALUE_LENGTH);
}

/** Keeps scheme, host and path; drops userinfo, query and fragment, which is
 *  where a credential would hide in a configured URL. */
function sanitiseUrl(raw: string) {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return `${url.protocol}//${url.host}${url.pathname}`.replace(/\/$/, '');
  } catch {
    return null;
  }
}

function sanitiseTimestamp(raw: string) {
  const parsed = Date.parse(raw.trim());
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/** One stored string → what the UI shows for it, plus whether it parsed. */
export function readValue(kind: ConfigValueKind, raw: string) {
  const text = sanitiseText(raw);
  if (!text) return { value: '', boolean: null, valid: false };

  if (kind === 'boolean') {
    const parsed = parseBoolean(text);
    return { value: text, boolean: parsed, valid: parsed !== null };
  }
  if (kind === 'url') {
    const url = sanitiseUrl(text);
    return { value: url ?? text, boolean: null, valid: url !== null };
  }
  if (kind === 'timestamp') {
    const iso = sanitiseTimestamp(text);
    return { value: iso ?? text, boolean: null, valid: iso !== null };
  }
  return { value: text, boolean: null, valid: true };
}

export function isRestrictedKey(
  key: string,
  isSecure: boolean | null | undefined,
) {
  if (isSecure === true) return true;
  if (CREDENTIAL_PATTERN.test(key)) return true;
  return CATALOGUE[key]?.restricted === true;
}

function toIso(value: Date | string | null | undefined) {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function timeOf(record: RawConfigRecord) {
  const iso = toIso(record.updatedAt) ?? toIso(record.createdAt);
  return iso ? Date.parse(iso) : 0;
}

/**
 * Which scope a record belongs to for the scope we are resolving, or
 * `undefined` if it belongs to none of them.
 *
 * The config service best-matches: a row applies when its `scopePath` is the
 * path of the page's own scope or one of its ancestors, and the deepest such
 * row wins (see `buildSetting`). `scopePath` has to match exactly, so a
 * malformed row (a truncated id, a stray space) resolves for nobody. An
 * ancestor's record is claimed by that ancestor, never passed off as set at
 * the page's own scope: a gate only ever *falls back* to it, visibly.
 */
function recordScope(
  record: RawConfigRecord,
  paths: ReturnType<typeof scopePaths>,
): ConfigScopeLevel | undefined {
  if (typeof record.scopePath !== 'string') return undefined;
  return paths.find(({ path }) => path === record.scopePath)?.scope;
}

function emptyHammertech(): HammertechStatus {
  return {
    state: 'unknown',
    scope: null,
    source: 'none',
    tenant: { state: 'missing', value: null, scope: null, source: 'none' },
    prestart: { state: 'not-configured', source: 'none' },
  };
}

/** A snapshot with nothing in it — the shape every failure path returns. */
export function emptySnapshot(
  organizationId: string,
  siteId: string | null,
  status: 'ok' | 'error' = 'ok',
  gateId: string | null = null,
): ConfigurationSnapshot {
  return {
    status,
    level: levelOf(siteId, gateId),
    organizationId,
    siteId,
    gateId,
    settings: [],
    restricted: [],
    unknownKeys: [],
    hammertech:
      status === 'error'
        ? {
            ...emptyHammertech(),
            // A failed read is "we could not tell", not "nothing is set".
            prestart: { state: 'unknown', source: 'none' },
          }
        : emptyHammertech(),
    siteOverrides: [],
    empty: true,
  };
}

/**
 * Rows → the contract the UI renders.
 *
 * Precedence (best match): **gate beats site beats organization beats
 * global**, and the winner is the deepest scope that has a record at all — a
 * gate that sets nothing inherits the site value, a site the organisation's,
 * and the panel labels it as inherited rather than pretending the page's own
 * scope set it.
 *
 * Several records can share one key *and* one scope (confirmed in igs-qa:
 * `CHECKIN_CONSOLIDATION` has two conflicting organisation-level rows, and
 * `HT_PRESTART_ENABLED` two for one site). The most recently updated row wins,
 * `createdAt` breaks a tie after that, and `records` reports the collision so
 * the UI can flag it. Nothing here picks an arbitrary row.
 *
 * `validity` is carried through as a cache-TTL hint and never filters a row:
 * read as an expiry it would discard 232 of igs-qa's 233 records, including
 * every live HammerTech setting.
 */
export function resolveConfiguration(
  records: RawConfigRecord[],
  organizationId: string,
  siteId: string | null,
  gateId: string | null = null,
): ConfigurationSnapshot {
  const snapshot = emptySnapshot(organizationId, siteId, 'ok', gateId);
  const paths = scopePaths(organizationId, siteId, gateId);

  /** key → scope → the records at that scope. */
  const byKey = new Map<string, Map<ConfigScopeLevel, RawConfigRecord[]>>();
  const restricted = new Map<string, Set<ConfigScopeLevel>>();
  const unknown = new Map<string, Set<ConfigScopeLevel>>();
  let matched = 0;

  for (const record of records) {
    const key = record.key?.trim();
    if (!key) continue;
    const scope = recordScope(record, paths);
    if (!scope) continue;
    matched += 1;

    if (isRestrictedKey(key, record.isSecure)) {
      const scopes = restricted.get(key) ?? new Set<ConfigScopeLevel>();
      scopes.add(scope);
      restricted.set(key, scopes);
      continue;
    }
    if (!CATALOGUE[key]) {
      // Uncatalogued: the name is carried through, the value never is.
      const scopes = unknown.get(key) ?? new Set<ConfigScopeLevel>();
      scopes.add(scope);
      unknown.set(key, scopes);
      continue;
    }

    const scopes =
      byKey.get(key) ?? new Map<ConfigScopeLevel, RawConfigRecord[]>();
    scopes.set(scope, [...(scopes.get(scope) ?? []), record]);
    byKey.set(key, scopes);
  }

  snapshot.empty = matched === 0;

  snapshot.settings = Object.entries(CATALOGUE)
    .filter(([, entry]) => !entry.restricted)
    .map(([key, entry]) => buildSetting(key, entry, byKey.get(key)))
    // A key with no record at any applicable scope is dropped outright. The
    // panel reports what the scope actually has, not the catalogue's wish
    // list — a wall of "Not configured" rows reads as a broken page. Where
    // the *absence* of a key matters (the HammerTech integration switch, its
    // tenant, pre-start), the integration card states it in words, driven by
    // `hammertech` below rather than by a placeholder row.
    .filter((setting) => setting.state !== 'missing')
    .sort(
      (left, right) =>
        (GROUP_RANK.get(left.group) ?? 0) -
          (GROUP_RANK.get(right.group) ?? 0) ||
        left.label.localeCompare(right.label),
    );

  snapshot.restricted = [...restricted.entries()]
    .map(([key, scopes]): ConfigRestriction => {
      const entry = CATALOGUE[key];
      return {
        // An uncatalogued credential key is withheld name and all:
        // `HAMMERTECH_TOKEN_<tenant>` would otherwise leak its tenant.
        label: entry?.label ?? 'Withheld secure setting',
        key: entry ? key : null,
        scopes: orderScopes(scopes),
      };
    })
    .sort((left, right) => left.label.localeCompare(right.label));

  snapshot.unknownKeys = [...unknown.keys()].sort();
  snapshot.hammertech = resolveHammertech(snapshot.settings, snapshot.level);
  return snapshot;
}

function orderScopes(scopes: Set<ConfigScopeLevel>) {
  return SCOPE_PRECEDENCE.filter((scope) => scopes.has(scope));
}

function buildSetting(
  key: string,
  entry: CatalogueEntry,
  scopeRecords: Map<ConfigScopeLevel, RawConfigRecord[]> | undefined,
): ConfigSetting {
  const scopes: ConfigScopeValue[] = [];

  for (const scope of SCOPE_PRECEDENCE) {
    const found = scopeRecords?.get(scope);
    if (!found?.length) continue;
    // Deterministic winner within one scope: newest updatedAt, then newest
    // createdAt. Never "whatever the cursor returned first".
    const [winner] = [...found].sort(
      (left, right) =>
        timeOf(right) - timeOf(left) ||
        (Date.parse(toIso(right.createdAt) ?? '') || 0) -
          (Date.parse(toIso(left.createdAt) ?? '') || 0),
    );
    const read = readValue(entry.kind, winner.value ?? '');
    scopes.push({
      scope,
      value: read.value,
      boolean: read.boolean,
      valid: read.valid,
      updatedAt: toIso(winner.updatedAt),
      validity: winner.validity?.trim() || null,
      records: found.length,
    });
  }

  const effective = scopes[0] ?? null;
  return {
    key,
    label: entry.label,
    description: entry.description,
    kind: entry.kind,
    group: entry.group,
    tier: entry.tier,
    scopes,
    effective,
    state: !effective ? 'missing' : effective.valid ? 'resolved' : 'invalid',
    note: entry.note ?? null,
  };
}

/**
 * The integration view of the HammerTech keys.
 *
 * - `HAMMERTECH_ENABLED` absent or unparseable is `unknown`, never `disabled`.
 * - The tenant comes from `HAMMERTECH_TENANT` only. `HAMMERTECHTENANT` is a
 *   different key with no identified consumer and is never substituted for it.
 * - The tenant is withheld (`hidden`) when the integration is explicitly
 *   disabled, so a disabled integration never advertises a live tenant.
 */
export function resolveHammertech(
  settings: ConfigSetting[],
  level: ConfigurationSnapshot['level'],
): HammertechStatus {
  const find = (key: string) => settings.find((setting) => setting.key === key);
  const enabledSetting = find('HAMMERTECH_ENABLED');
  const enabled = enabledSetting?.effective ?? null;
  const tenantSetting = find('HAMMERTECH_TENANT');

  const state: HammertechStatus['state'] =
    enabled?.boolean === true
      ? 'enabled'
      : enabled?.boolean === false
        ? 'disabled'
        : 'unknown';
  const decided = state !== 'unknown';

  return {
    state,
    scope: decided ? (enabled?.scope ?? null) : null,
    // Resolved here, not in the card: only this layer can see that a site
    // value is displacing an organisation one rather than standing alone.
    source:
      decided && enabledSetting ? settingSource(enabledSetting, level) : 'none',
    tenant: resolveTenant(state, tenantSetting, level),
    prestart: featureOf(find('HT_PRESTART_ENABLED'), level),
  };
}

/**
 * A boolean setting as the integration cards report it.
 *
 * The three outcomes are kept apart on purpose: no record at any applicable
 * scope is `not-configured`, a record whose value will not parse is
 * `unknown`, and neither is ever rounded down to `disabled`.
 */
function featureOf(
  setting: ConfigSetting | undefined,
  level: ConfigurationSnapshot['level'],
): HammertechFeature {
  const state = featureState(setting);
  const decided = state === 'enabled' || state === 'disabled';
  return {
    state,
    source: decided && setting ? settingSource(setting, level) : 'none',
  };
}

/**
 * Enabled / disabled / not-configured / unknown for a **boolean** setting,
 * shared by the integration cards and every boolean row, so one rule decides
 * all four.
 *
 * A setting of any other kind returns `unknown` rather than guessing: it
 * carries a value, not a switch. Callers that can render a value (see
 * `ValueChip`) check `kind` first and never ask this about a text, URL or
 * timestamp setting.
 */
export function featureState(
  setting: ConfigSetting | null | undefined,
): FeatureState {
  if (!setting || setting.state === 'missing' || !setting.effective)
    return 'not-configured';
  if (setting.state === 'invalid') return 'unknown';
  if (setting.kind !== 'boolean') return 'unknown';
  return setting.effective.boolean ? 'enabled' : 'disabled';
}

/**
 * Where an effective value came from, judged against the page's own scope.
 *
 * This is the only place scope precedence is turned into a label. Components
 * render `SOURCE_LABEL[settingSource(...)]`; none of them walks `scopes`
 * itself, so the organisation page and the site page cannot drift into
 * describing the same record differently.
 */
export function settingSource(
  setting: ConfigSetting,
  level: ConfigurationSnapshot['level'],
): ConfigSourceKind {
  const effective = setting.effective;
  if (!effective) return 'none';
  const source = scopeSource(effective.scope, level);
  // More than one scope defines the key, so a site or gate value is
  // displacing something: an override, not just a local setting.
  if (setting.scopes.length > 1) {
    if (source === 'site') return 'site-override';
    if (source === 'gate') return 'gate-override';
  }
  return source;
}

/**
 * The same judgement for a bare scope, used by the integration cards, which
 * hold a resolved scope rather than a whole `ConfigSetting`. Keeping it here
 * means no component decides what "inherited" means.
 */
export function scopeSource(
  scope: ConfigScopeLevel | null | undefined,
  level: ConfigurationSnapshot['level'],
): ConfigSourceKind {
  if (scope === 'gate') return 'gate';
  if (scope === 'site') return level === 'gate' ? 'site-inherited' : 'site';
  if (scope === 'organization')
    return level === 'organization' ? 'organisation' : 'organisation-inherited';
  if (scope === 'global') return 'global-inherited';
  return 'none';
}

/** Settings at one tier, in catalogue display order. */
export function settingsByTier(
  settings: ConfigSetting[],
  tier: ConfigTier,
): ConfigSetting[] {
  return settings.filter((setting) => setting.tier === tier);
}

/**
 * The compact list the overviews render: feature flags that actually have a
 * value, with anything a site sets for itself first so an override is the
 * first thing an agent sees.
 */
export function overviewSettings(
  snapshot: ConfigurationSnapshot,
): ConfigSetting[] {
  const rank = (setting: ConfigSetting) =>
    setting.effective ? SCOPE_PRECEDENCE.indexOf(setting.effective.scope) : 0;
  return settingsByTier(snapshot.settings, 'primary').sort(
    (left, right) =>
      (snapshot.level !== 'organization' ? rank(left) - rank(right) : 0) ||
      left.label.localeCompare(right.label),
  );
}

function resolveTenant(
  state: HammertechStatus['state'],
  setting: ConfigSetting | undefined,
  level: ConfigurationSnapshot['level'],
): HammertechTenant {
  const hidden: HammertechTenant = {
    state: 'hidden',
    value: null,
    scope: null,
    source: 'none',
  };
  // A disabled integration never advertises a live tenant.
  if (state === 'disabled') return hidden;

  const tenant = setting?.effective ?? null;
  if (!tenant || !setting) return { ...hidden, state: 'missing' };
  if (!TENANT_PATTERN.test(tenant.value))
    return { ...hidden, state: 'invalid', scope: tenant.scope };
  return {
    state: 'available',
    value: tenant.value,
    scope: tenant.scope,
    source: settingSource(setting, level),
  };
}

/** Label for a key the override summary reports on. */
export function labelForKey(key: string) {
  return CATALOGUE[key]?.label ?? key;
}

/** Keys the site-override summary is allowed to report — catalogued and not
 *  restricted, so the summary can never surface a credential's values. */
export function reportableKeys() {
  return Object.entries(CATALOGUE)
    .filter(([, entry]) => !entry.restricted)
    .map(([key]) => key);
}

export function kindForKey(key: string): ConfigValueKind {
  return CATALOGUE[key]?.kind ?? 'text';
}

/**
 * The records that apply to one scope: its own and every ancestor's, matched
 * on `scopePath` (the config service's identity for a row; it is what the
 * unique index uses). Never the denormalised top-level `organization`, which
 * disagrees with the path on some rows. Ancestor rows are fetched so the
 * page can visibly *fall back* to them.
 */
export function configScopeFilter(
  organizationId: string,
  siteId?: string | null,
  gateId?: string | null,
) {
  return {
    scopePath: {
      $in: scopePaths(organizationId, siteId, gateId).map(({ path }) => path),
    },
  };
}

/** At most this many distinct values are reported per overridden key. */
const MAX_OVERRIDE_VALUES = 4;

export interface OverrideRow {
  _id: string;
  sites: (string | null)[];
  values: (string | null)[];
}

/**
 * Grouped site-scope rows → the "an organisation value does not apply
 * everywhere" summary. Only catalogued, non-restricted keys are ever passed
 * in (see `reportableKeys`), so no credential value can reach it.
 */
export function summariseOverrides(rows: OverrideRow[]) {
  return rows
    .map((row) => ({
      key: row._id,
      label: labelForKey(row._id),
      sites: new Set(row.sites.filter(Boolean)).size,
      values: [
        ...new Set(
          row.values
            .filter((value): value is string => typeof value === 'string')
            .map((value) => readValue(kindForKey(row._id), value).value)
            .filter(Boolean),
        ),
      ]
        .sort()
        .slice(0, MAX_OVERRIDE_VALUES),
    }))
    .filter((row) => row.sites > 0)
    .sort(
      (left, right) =>
        right.sites - left.sites || left.label.localeCompare(right.label),
    );
}

/** The three branches the panel renders. Kept here so the component holds no
 *  decision logic of its own. */
export function panelState(snapshot: ConfigurationSnapshot) {
  if (snapshot.status === 'error') return 'error' as const;
  if (snapshot.empty) return 'empty' as const;
  return 'ready' as const;
}
