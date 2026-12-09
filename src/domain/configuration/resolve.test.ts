// Run: node --test src/domain/configuration/resolve.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  configScopeFilter,
  emptySnapshot,
  featureState,
  isRestrictedKey,
  kindForKey,
  overviewSettings,
  panelState,
  parseBoolean,
  readValue,
  reportableKeys,
  resolveConfiguration,
  scopeSource,
  settingSource,
  summariseOverrides,
  type RawConfigRecord,
} from './resolve.ts';

const ORG = '68411f1e17c25ba3aca7d513';
const SITE = '6a608e8ff1c9185749dfddaf';
const OTHER_ORG = '6a7c5ff950b369c9bba18a26';
const OTHER_SITE = '6abbea9045b27f7d00999b5b';
const GATE = '6ae1a8c2f1c9185749dfdd01';
const SITE_PATH = `organization:${ORG}/site:${SITE}`;

/** The real row shape: `value` is always a string, `scopePath` is the scope. */
function record(
  key: string,
  value: string,
  scope: 'global' | 'org' | 'site' | 'gate',
  overrides: Partial<RawConfigRecord> = {},
): RawConfigRecord {
  const base: RawConfigRecord = {
    key,
    value,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    validity: '1d',
    isSecure: false,
    scopePath:
      scope === 'global'
        ? ''
        : scope === 'org'
          ? `organization:${ORG}`
          : scope === 'site'
            ? SITE_PATH
            : `${SITE_PATH}/gate:${GATE}`,
  };
  return { ...base, ...overrides };
}

const settingFor = (
  records: RawConfigRecord[],
  key: string,
  siteId: string | null = null,
  gateId: string | null = null,
) =>
  resolveConfiguration(records, ORG, siteId, gateId).settings.find(
    (s) => s.key === key,
  );

// ---------------------------------------------------------------- scope ----

test('organisation scope resolves an organisation-level record', () => {
  const setting = settingFor(
    [record('SYNCACCESSFOBS', 'true', 'org')],
    'SYNCACCESSFOBS',
  );
  assert.equal(setting?.state, 'resolved');
  assert.equal(setting?.effective?.scope, 'organization');
  assert.equal(setting?.effective?.boolean, true);
});

test('site scope resolves a site-level record', () => {
  const setting = settingFor(
    [record('SYNCACCESSFOBS', 'false', 'site')],
    'SYNCACCESSFOBS',
    SITE,
  );
  assert.equal(setting?.effective?.scope, 'site');
  assert.equal(setting?.effective?.boolean, false);
});

test('a site falls back to the organisation value and reports it as inherited', () => {
  const setting = settingFor(
    [record('SYNCPROFILEPICTURE', 'true', 'org')],
    'SYNCPROFILEPICTURE',
    SITE,
  );
  assert.equal(setting?.effective?.scope, 'organization');
  assert.equal(setting?.scopes.length, 1);
});

test('site overrides organisation overrides global, and the losers stay visible', () => {
  const setting = settingFor(
    [
      record('CHECKIN_FILTER', 'true', 'global'),
      record('CHECKIN_FILTER', 'true', 'org'),
      record('CHECKIN_FILTER', 'false', 'site'),
    ],
    'CHECKIN_FILTER',
    SITE,
  );
  assert.equal(setting?.effective?.scope, 'site');
  assert.equal(setting?.effective?.boolean, false);
  assert.deepEqual(
    setting?.scopes.map((s) => s.scope),
    ['site', 'organization', 'global'],
  );
});

test('an organisation value does not leak into a site page as a site value', () => {
  const setting = settingFor(
    [record('SYNCACCESSFOBS', 'true', 'org')],
    'SYNCACCESSFOBS',
    SITE,
  );
  assert.notEqual(setting?.effective?.scope, 'site');
});

test('records scoped to another organisation or site are ignored', () => {
  const records = [
    record('SYNCACCESSFOBS', 'true', 'org', {
      scopePath: `organization:${OTHER_ORG}`,
    }),
    record('SYNCACCESSFOBS', 'true', 'site', {
      scopePath: `organization:${ORG}/site:${OTHER_SITE}`,
    }),
  ];
  assert.equal(resolveConfiguration(records, ORG, SITE).empty, true);
});

test('a truncated scope id matches nothing (the HAMMERTECHTENANT row in QA)', () => {
  const records = [
    record('HAMMERTECHTENANT', 'irongate456', 'org', {
      scopePath: 'organization:68411f1e17c',
      // The denormalised top-level org is the full id; scopePath is what counts.
    }),
  ];
  const snapshot = resolveConfiguration(records, ORG, null);
  assert.equal(
    snapshot.settings.some((s) => s.key === 'HAMMERTECHTENANT'),
    false,
  );
  assert.equal(snapshot.empty, true);
});

test('a global record is claimed by both organisation and site scopes', () => {
  const records = [record('HT_SYNC_AUTO_SIGNOUT', 'false', 'global')];
  for (const site of [null, SITE]) {
    const setting = settingFor(records, 'HT_SYNC_AUTO_SIGNOUT', site);
    assert.equal(setting?.effective?.scope, 'global');
  }
});

// ------------------------------------------------------------ precedence ----

test('duplicate records at one scope: the most recently updated wins', () => {
  const setting = settingFor(
    [
      record('CHECKIN_CONSOLIDATION', 'true', 'org', {
        updatedAt: new Date('2026-06-16T03:27:49.946Z'),
      }),
      record('CHECKIN_CONSOLIDATION', 'false', 'org', {
        updatedAt: new Date('2026-06-16T03:31:19.857Z'),
      }),
    ],
    'CHECKIN_CONSOLIDATION',
  );
  assert.equal(setting?.effective?.boolean, false);
  assert.equal(setting?.effective?.records, 2);
});

test('the duplicate winner does not depend on input order', () => {
  const newer = record('CHECKIN_FILTER', 'false', 'org', {
    updatedAt: new Date('2026-06-16T03:31:19.857Z'),
  });
  const older = record('CHECKIN_FILTER', 'true', 'org', {
    updatedAt: new Date('2026-06-16T03:27:49.946Z'),
  });
  for (const order of [
    [newer, older],
    [older, newer],
  ]) {
    assert.equal(
      settingFor(order, 'CHECKIN_FILTER')?.effective?.boolean,
      false,
    );
  }
});

test('validity never filters a record out', () => {
  // Every QA row is "expired" if validity is read as a TTL from updatedAt.
  const setting = settingFor(
    [
      record('HT_PRESTART_ENABLED', 'true', 'org', {
        validity: '2s',
        updatedAt: new Date('2020-01-01T00:00:00.000Z'),
      }),
    ],
    'HT_PRESTART_ENABLED',
  );
  assert.equal(setting?.state, 'resolved');
  assert.equal(setting?.effective?.validity, '2s');
});

// ----------------------------------------------------------------- values ----

test('parseBoolean accepts the spellings seen in the wild and rejects the rest', () => {
  for (const text of ['true', 'TRUE', ' true ', '1', 'yes', 'on', 'enabled'])
    assert.equal(parseBoolean(text), true, text);
  for (const text of ['false', 'FALSE', '0', 'no', 'off', 'disabled'])
    assert.equal(parseBoolean(text), false, text);
  for (const text of ['', 'maybe', 'internalIdentifier', '2'])
    assert.equal(parseBoolean(text), null, text);
});

test('an unparseable boolean is invalid, not false', () => {
  const setting = settingFor(
    [record('HAMMERTECH_ENABLED', 'sometimes', 'org')],
    'HAMMERTECH_ENABLED',
  );
  assert.equal(setting?.state, 'invalid');
  assert.equal(setting?.effective?.boolean, null);
});

test('an empty value is invalid rather than silently resolved', () => {
  const setting = settingFor(
    [record('ACCESS_METHOD', '   ', 'org')],
    'ACCESS_METHOD',
  );
  assert.equal(setting?.state, 'invalid');
});

test('ACCESS_METHOD is text, not a boolean', () => {
  const setting = settingFor(
    [record('ACCESS_METHOD', 'internalIdentifier', 'org')],
    'ACCESS_METHOD',
  );
  assert.equal(setting?.kind, 'text');
  assert.equal(setting?.state, 'resolved');
  assert.equal(setting?.effective?.value, 'internalIdentifier');
});

test('a URL keeps scheme, host and path and drops anything that could carry a secret', () => {
  const read = readValue(
    'url',
    'https://user:pw@au-api.hammertechonline.com/api/v1?token=abc#frag',
  );
  assert.equal(read.valid, true);
  assert.equal(read.value, 'https://au-api.hammertechonline.com/api/v1');
  assert.equal(read.value.includes('token'), false);
  assert.equal(read.value.includes('pw'), false);
});

test('a non-http URL is rejected', () => {
  assert.equal(readValue('url', 'javascript:alert(1)').valid, false);
});

test('control characters are stripped and long values are capped', () => {
  const raw = `a${String.fromCharCode(0)}b${String.fromCharCode(27)}c`;
  assert.equal(readValue('text', raw).value, 'a b c');
  assert.equal(readValue('text', 'x'.repeat(5000)).value.length, 200);
});

test('a timestamp is normalised, and nonsense is flagged invalid', () => {
  assert.equal(
    readValue('timestamp', '2026-10-18T15:30:00.258Z').value,
    '2026-10-18T15:30:00.258Z',
  );
  assert.equal(readValue('timestamp', 'not a date').valid, false);
});

// -------------------------------------------------------------- secrets ----

test('isSecure is honoured and is not relied on alone', () => {
  assert.equal(isRestrictedKey('HAMMERTECH_TOKEN_irongate', true), true);
  // Stored with isSecure:false in QA — the denylist is what catches it.
  assert.equal(isRestrictedKey('HAMMERTECH_PASSWORD', false), true);
  assert.equal(isRestrictedKey('HAMMERTECH_EMAIL', false), true);
  assert.equal(isRestrictedKey('SOME_NEW_API_KEY', false), true);
  assert.equal(isRestrictedKey('HAMMERTECH_ENABLED', false), false);
});

test('secure settings never reach the settings list or carry a value', () => {
  const snapshot = resolveConfiguration(
    [
      record('HAMMERTECH_PASSWORD', 'hunter2hunter', 'org'),
      record('HAMMERTECH_EMAIL', 'svc@example.com', 'org'),
      record('HAMMERTECH_TOKEN_irongate', 'ey.JWT.value', 'org', {
        isSecure: true,
      }),
      record('HAMMERTECH_ENABLED', 'true', 'org'),
    ],
    ORG,
    null,
  );

  const serialised = JSON.stringify(snapshot);
  for (const secret of ['hunter2hunter', 'svc@example.com', 'ey.JWT.value'])
    assert.equal(serialised.includes(secret), false, secret);
  assert.equal(
    snapshot.settings.some((s) => s.key.includes('PASSWORD')),
    false,
  );
  assert.equal(snapshot.restricted.length, 3);
});

test('an uncatalogued credential key is withheld name and all', () => {
  const snapshot = resolveConfiguration(
    [record('HAMMERTECH_TOKEN_irongate', 'ey.JWT', 'org', { isSecure: true })],
    ORG,
    null,
  );
  assert.equal(JSON.stringify(snapshot).includes('irongate'), false);
  assert.equal(snapshot.restricted[0].key, null);
  assert.equal(snapshot.restricted[0].label, 'Withheld secure setting');
});

test('a catalogued credential key keeps its name but never its value', () => {
  const snapshot = resolveConfiguration(
    [record('HAMMERTECH_PASSWORD', 'secret-value', 'org')],
    ORG,
    null,
  );
  assert.equal(snapshot.restricted[0].key, 'HAMMERTECH_PASSWORD');
  assert.equal(JSON.stringify(snapshot).includes('secret-value'), false);
});

test('an uncatalogued ordinary key is listed by name, never by value', () => {
  const snapshot = resolveConfiguration(
    [record('SOME_FUTURE_FLAG', 'surprising-value', 'org')],
    ORG,
    null,
  );
  assert.deepEqual(snapshot.unknownKeys, ['SOME_FUTURE_FLAG']);
  assert.equal(JSON.stringify(snapshot).includes('surprising-value'), false);
});

test('reportableKeys excludes every restricted key', () => {
  for (const key of reportableKeys())
    assert.equal(isRestrictedKey(key, false), false);
});

// ----------------------------------------------------------- hammertech ----

test('enabled integration with a tenant shows the tenant', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    null,
  );
  assert.equal(hammertech.state, 'enabled');
  assert.equal(hammertech.scope, 'organization');
  assert.equal(hammertech.tenant.state, 'available');
  assert.equal(hammertech.tenant.value, 'irongate');
});

test('enabled integration with no tenant reports missing, not a blank tenant', () => {
  const { hammertech } = resolveConfiguration(
    [record('HAMMERTECH_ENABLED', 'true', 'org')],
    ORG,
    null,
  );
  assert.equal(hammertech.state, 'enabled');
  assert.equal(hammertech.tenant.state, 'missing');
  assert.equal(hammertech.tenant.value, null);
});

test('enabled integration with an unusable tenant reports invalid', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_TENANT', 'not a tenant!', 'org'),
    ],
    ORG,
    null,
  );
  assert.equal(hammertech.tenant.state, 'invalid');
  assert.equal(hammertech.tenant.value, null);
});

test('a disabled integration withholds the tenant from the integration summary', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'false', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    null,
  );
  assert.equal(hammertech.state, 'disabled');
  assert.equal(hammertech.tenant.state, 'hidden');
  assert.equal(hammertech.tenant.value, null);
});

test('a missing HAMMERTECH_ENABLED is unknown, never disabled', () => {
  const { hammertech } = resolveConfiguration([], ORG, null);
  assert.equal(hammertech.state, 'unknown');
  assert.equal(hammertech.scope, null);
});

test('an unparseable HAMMERTECH_ENABLED is unknown, never disabled', () => {
  const { hammertech } = resolveConfiguration(
    [record('HAMMERTECH_ENABLED', 'yes-ish', 'org')],
    ORG,
    null,
  );
  assert.equal(hammertech.state, 'unknown');
  assert.equal(hammertech.scope, null);
});

test('HAMMERTECHTENANT is never substituted for HAMMERTECH_TENANT', () => {
  const { hammertech, settings } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECHTENANT', 'irongate456', 'org'),
    ],
    ORG,
    null,
  );
  assert.equal(hammertech.tenant.state, 'missing');
  // It is still shown as its own key, with the caveat attached.
  const alternate = settings.find((s) => s.key === 'HAMMERTECHTENANT');
  assert.equal(alternate?.effective?.value, 'irongate456');
  assert.ok(alternate?.note);
});

test('the HammerTech card gets a ready-made source label, not a bare scope', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    SITE,
  );
  assert.equal(hammertech.source, 'organisation-inherited');
  assert.equal(hammertech.tenant.source, 'organisation-inherited');
  // And the same records read as owned when viewed from the organisation.
  const fromOrg = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    null,
  ).hammertech;
  assert.equal(fromOrg.source, 'organisation');
  assert.equal(fromOrg.tenant.source, 'organisation');
});

test('an unknown integration status carries no source to display', () => {
  const { hammertech } = resolveConfiguration([], ORG, null);
  assert.equal(hammertech.source, 'none');
  assert.equal(hammertech.tenant.source, 'none');
});

test('a withheld tenant exposes neither value nor source', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'false', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    null,
  );
  assert.equal(hammertech.tenant.state, 'hidden');
  assert.equal(hammertech.tenant.source, 'none');
  assert.equal(JSON.stringify(hammertech).includes('irongate'), false);
});

test('a site may enable the integration the organisation left unset', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'site'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    SITE,
  );
  assert.equal(hammertech.state, 'enabled');
  assert.equal(hammertech.scope, 'site');
  assert.equal(hammertech.tenant.scope, 'organization');
});

test('a site may disable an integration the organisation enabled', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_ENABLED', 'false', 'site'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
    ],
    ORG,
    SITE,
  );
  assert.equal(hammertech.state, 'disabled');
  assert.equal(hammertech.tenant.state, 'hidden');
});

test('pre-start resolves independently of the integration switch', () => {
  const { hammertech } = resolveConfiguration(
    [
      record('HT_PRESTART_ENABLED', 'true', 'org'),
      record('HT_PRESTART_ENABLED', 'false', 'site'),
    ],
    ORG,
    SITE,
  );
  // The site has its own record *and* the organisation has one, so this is
  // an override, not merely a site-local setting.
  assert.deepEqual(hammertech.prestart, {
    state: 'disabled',
    source: 'site-override',
  });
});

test('an unset pre-start is not-configured, not disabled', () => {
  const { hammertech } = resolveConfiguration(
    [record('HAMMERTECH_ENABLED', 'true', 'org')],
    ORG,
    null,
  );
  assert.deepEqual(hammertech.prestart, {
    state: 'not-configured',
    source: 'none',
  });
});

test('an unreadable pre-start is unknown, not disabled', () => {
  const { hammertech } = resolveConfiguration(
    [record('HT_PRESTART_ENABLED', 'perhaps', 'org')],
    ORG,
    null,
  );
  assert.deepEqual(hammertech.prestart, { state: 'unknown', source: 'none' });
});

test('keys with no record at any scope are dropped, not shown as "Not configured"', () => {
  const { settings, hammertech } = resolveConfiguration(
    [record('REGION', 'au', 'global')],
    ORG,
    null,
  );
  assert.deepEqual(
    settings.map((s) => s.key),
    ['REGION'],
  );
  // The absence still reaches the UI — through the integration status, which
  // is what the card reports, rather than through a placeholder row.
  assert.equal(hammertech.state, 'unknown');
  assert.equal(hammertech.tenant.state, 'missing');
});

// ------------------------------------------------- source / tier / state ----

test('settingSource labels a site value that displaces another scope as an override', () => {
  const setting = settingFor(
    [
      record('SYNCACCESSFOBS', 'true', 'org'),
      record('SYNCACCESSFOBS', 'false', 'site'),
    ],
    'SYNCACCESSFOBS',
    SITE,
  )!;
  assert.equal(settingSource(setting, 'site'), 'site-override');
});

test('settingSource labels a site-only value as set on site, not an override', () => {
  const setting = settingFor(
    [record('SYNCACCESSFOBS', 'false', 'site')],
    'SYNCACCESSFOBS',
    SITE,
  )!;
  assert.equal(settingSource(setting, 'site'), 'site');
});

test('the same organisation record reads as inherited on a site and owned on the org', () => {
  const records = [record('SYNCACCESSFOBS', 'true', 'org')];
  assert.equal(
    settingSource(settingFor(records, 'SYNCACCESSFOBS', SITE)!, 'site'),
    'organisation-inherited',
  );
  assert.equal(
    settingSource(settingFor(records, 'SYNCACCESSFOBS')!, 'organization'),
    'organisation',
  );
});

test('a global record reads as inherited at both levels', () => {
  const records = [record('HT_SYNC_AUTO_SIGNOUT', 'false', 'global')];
  for (const [site, level] of [
    [null, 'organization'],
    [SITE, 'site'],
  ] as const) {
    const setting = settingFor(records, 'HT_SYNC_AUTO_SIGNOUT', site)!;
    assert.equal(settingSource(setting, level), 'global-inherited');
  }
});

test('scopeSource matches settingSource for a bare scope', () => {
  assert.equal(scopeSource('site', 'site'), 'site');
  assert.equal(scopeSource('organization', 'site'), 'organisation-inherited');
  assert.equal(scopeSource('organization', 'organization'), 'organisation');
  assert.equal(scopeSource('global', 'organization'), 'global-inherited');
  assert.equal(scopeSource(null, 'site'), 'none');
});

test('featureState keeps enabled, disabled, not-configured and unknown apart', () => {
  const on = settingFor(
    [record('CHECKIN_FILTER', 'true', 'org')],
    'CHECKIN_FILTER',
  );
  const off = settingFor(
    [record('CHECKIN_FILTER', 'false', 'org')],
    'CHECKIN_FILTER',
  );
  const bad = settingFor(
    [record('CHECKIN_FILTER', 'wat', 'org')],
    'CHECKIN_FILTER',
  );
  assert.equal(featureState(on), 'enabled');
  assert.equal(featureState(off), 'disabled');
  assert.equal(featureState(bad), 'unknown');
  assert.equal(featureState(undefined), 'not-configured');
  assert.equal(featureState(null), 'not-configured');
});

test('featureState never claims a non-boolean setting is enabled', () => {
  const text = settingFor(
    [record('ACCESS_METHOD', 'internalIdentifier', 'org')],
    'ACCESS_METHOD',
  );
  assert.equal(featureState(text), 'unknown');
});

test('the overview shows only primary-tier settings, never integration keys', () => {
  const snapshot = resolveConfiguration(
    [
      record('HAMMERTECH_ENABLED', 'true', 'org'),
      record('HAMMERTECH_TENANT', 'irongate', 'org'),
      record('HAMMERTECH_URL', 'https://au-api.hammertechonline.com', 'org'),
      record('SYNCACCESSFOBS', 'true', 'org'),
      record('CHECKIN_FILTER', 'false', 'org'),
    ],
    ORG,
    null,
  );
  // Ordered by readable label, so "Access fob sync" precedes "Check-in
  // filtering" regardless of key spelling.
  const overview = overviewSettings(snapshot).map((s) => s.key);
  assert.deepEqual(overview, ['SYNCACCESSFOBS', 'CHECKIN_FILTER']);
  // Everything still reaches the advanced list.
  assert.equal(snapshot.settings.length, 5);
});

test('the site overview puts site values before inherited ones', () => {
  const snapshot = resolveConfiguration(
    [
      record('ACCESS_METHOD', 'internalIdentifier', 'org'),
      record('SYNCPROFILEPICTURE', 'true', 'org'),
      record('SYNCACCESSFOBS', 'false', 'site'),
    ],
    ORG,
    SITE,
  );
  assert.equal(overviewSettings(snapshot)[0].key, 'SYNCACCESSFOBS');
});

test('integration-tier keys are excluded from the overview but kept for advanced', () => {
  for (const key of [
    'HAMMERTECH_ENABLED',
    'HAMMERTECH_TENANT',
    'HT_PRESTART_ENABLED',
  ])
    assert.equal(kindForKey(key) !== undefined, true, key);
  const snapshot = resolveConfiguration(
    [record('HT_PRESTART_ENABLED', 'true', 'org')],
    ORG,
    null,
  );
  assert.equal(snapshot.settings[0].tier, 'integration');
  assert.deepEqual(overviewSettings(snapshot), []);
});

// ---------------------------------------------------- snapshot / filters ----

test('an empty scope reports empty, not error', () => {
  const snapshot = resolveConfiguration([], ORG, null);
  assert.equal(snapshot.empty, true);
  assert.equal(snapshot.status, 'ok');
  assert.equal(panelState(snapshot), 'empty');
});

test('a failed read produces the error snapshot the panel renders', () => {
  const snapshot = emptySnapshot(ORG, SITE, 'error');
  assert.equal(panelState(snapshot), 'error');
  assert.equal(snapshot.level, 'site');
  assert.deepEqual(snapshot.settings, []);
  assert.equal(snapshot.hammertech.state, 'unknown');
  // A fault, not a gap: an unreadable database must not look like "nothing
  // is configured here".
  assert.equal(snapshot.hammertech.prestart.state, 'unknown');
});

test('an empty scope reports features as not configured, not unknown', () => {
  const snapshot = emptySnapshot(ORG, null);
  assert.equal(snapshot.hammertech.prestart.state, 'not-configured');
});

test('panelState reports ready once anything resolves', () => {
  const snapshot = resolveConfiguration(
    [record('REGION', 'au', 'global')],
    ORG,
    null,
  );
  assert.equal(panelState(snapshot), 'ready');
});

test('the scope filter lists the page scope and every ancestor path', () => {
  assert.deepEqual(configScopeFilter(ORG, '').scopePath.$in, [
    '',
    `organization:${ORG}`,
  ]);
  assert.deepEqual(configScopeFilter(ORG, SITE, GATE).scopePath.$in, [
    '',
    `organization:${ORG}`,
    SITE_PATH,
    `${SITE_PATH}/gate:${GATE}`,
  ]);
});

test('a gate id without a site adds no gate path', () => {
  assert.equal(configScopeFilter(ORG, '', GATE).scopePath.$in.length, 2);
});

test('the scope filter matches on scopePath, never the denormalised organization', () => {
  const serialised = JSON.stringify(configScopeFilter(ORG, SITE, GATE));
  assert.equal(serialised.includes('"organization":'), false);
  assert.equal(serialised.includes('scopePath'), true);
});

test('a gate falls back to its site, then organisation, then global (best match)', () => {
  const all = [
    record('SYNCACCESSFOBS', 'false', 'global'),
    record('SYNCACCESSFOBS', 'false', 'org'),
    record('SYNCACCESSFOBS', 'true', 'site'),
  ];
  const inherited = settingFor(all, 'SYNCACCESSFOBS', SITE, GATE);
  assert.equal(inherited?.effective?.scope, 'site');
  assert.equal(settingSource(inherited!, 'gate'), 'site-inherited');

  const own = settingFor(
    [...all, record('SYNCACCESSFOBS', 'false', 'gate')],
    'SYNCACCESSFOBS',
    SITE,
    GATE,
  );
  assert.equal(own?.effective?.scope, 'gate');
  assert.equal(own?.effective?.boolean, false);
  assert.deepEqual(
    own?.scopes.map((s) => s.scope),
    ['gate', 'site', 'organization', 'global'],
  );
  assert.equal(settingSource(own!, 'gate'), 'gate-override');
});

test('a gate-only value is "set on gate", not an override', () => {
  const setting = settingFor(
    [record('CHECKIN_FILTER', 'true', 'gate')],
    'CHECKIN_FILTER',
    SITE,
    GATE,
  );
  assert.equal(settingSource(setting!, 'gate'), 'gate');
});

test('gate rows never leak into the site or organisation view', () => {
  const rows = [record('CHECKIN_FILTER', 'true', 'gate')];
  assert.equal(settingFor(rows, 'CHECKIN_FILTER', SITE), undefined);
  assert.equal(settingFor(rows, 'CHECKIN_FILTER', null), undefined);
});

test('another gate of the same site is ignored', () => {
  const rows = [
    record('CHECKIN_FILTER', 'true', 'gate', {
      scopePath: `${SITE_PATH}/gate:6ae1a8c2f1c9185749dfdd99`,
    }),
  ];
  assert.equal(settingFor(rows, 'CHECKIN_FILTER', SITE, GATE), undefined);
});

test('a malformed scopePath (stray space) resolves for nobody', () => {
  const rows = [
    record('CHECKIN_FILTER', 'true', 'org', {
      scopePath: `organization: ${ORG}`,
    }),
  ];
  assert.equal(settingFor(rows, 'CHECKIN_FILTER'), undefined);
});

test('a row with no scopePath at all is not treated as global', () => {
  const rows = [
    record('CHECKIN_FILTER', 'true', 'global', { scopePath: null }),
  ];
  assert.equal(settingFor(rows, 'CHECKIN_FILTER'), undefined);
});

test('the empty snapshot of a gate reports the gate level', () => {
  const snapshot = emptySnapshot(ORG, SITE, 'ok', GATE);
  assert.equal(snapshot.level, 'gate');
  assert.equal(snapshot.gateId, GATE);
});

test('site overrides are counted per key and deduplicated', () => {
  const summary = summariseOverrides([
    {
      _id: 'HT_PRESTART_ENABLED',
      sites: [SITE, OTHER_SITE, SITE, null],
      values: ['true', 'false', 'true'],
    },
    { _id: 'SYNCACCESSFOBS', sites: [SITE], values: ['false'] },
  ]);
  assert.deepEqual(
    summary.map((row) => [row.key, row.sites, row.values]),
    [
      ['HT_PRESTART_ENABLED', 2, ['false', 'true']],
      ['SYNCACCESSFOBS', 1, ['false']],
    ],
  );
  assert.equal(summary[0].label, 'HammerTech pre-start');
});

test('an override row with no site is dropped', () => {
  assert.deepEqual(
    summariseOverrides([{ _id: 'REGION', sites: [], values: [] }]),
    [],
  );
});
