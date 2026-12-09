// Run: node --test src/domain/third-party-connector/map.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  connectorLabel,
  mapOrgConnector,
  mapSiteConnector,
  UNKNOWN_ORG_STATUS,
  UNKNOWN_SITE_STATUS,
} from './map.ts';

test('a site with an enabled project is enabled', () => {
  const status = mapSiteConnector({
    name: 'IGS Prestart',
    ht_projectId: '4ff0a948-5875-4b70-b922-4397372cb076',
    enabled: true,
    workerSyncEnabled: true,
    preStartConfig: { active: false },
  });
  assert.equal(status.state, 'enabled');
  assert.equal(status.projectName, 'IGS Prestart');
  assert.equal(status.workerSyncEnabled, true);
  assert.equal(status.prestartActive, false);
});

test('a site with a switched-off project is disabled, not unlinked', () => {
  assert.equal(
    mapSiteConnector({ name: 'x', enabled: false }).state,
    'disabled',
  );
});

test('a site with no project is unlinked, not disabled', () => {
  assert.equal(mapSiteConnector(null).state, 'unlinked');
  assert.equal(mapSiteConnector(undefined).state, 'unlinked');
});

test('a missing enabled flag is treated as not enabled rather than crashing', () => {
  assert.equal(mapSiteConnector({ name: 'x' }).state, 'disabled');
});

test('absent optional fields stay null rather than becoming false', () => {
  const status = mapSiteConnector({ enabled: true });
  assert.equal(status.workerSyncEnabled, null);
  assert.equal(status.prestartActive, null);
  assert.equal(status.projectName, null);
  assert.equal(status.projectId, null);
});

test('an unreadable connector is unknown, distinct from unlinked', () => {
  assert.equal(UNKNOWN_SITE_STATUS.state, 'unknown');
  assert.equal(UNKNOWN_ORG_STATUS.state, 'unknown');
});

test('connector names are trimmed, capped and never empty strings', () => {
  assert.equal(connectorLabel('  Mig QA TPC  '), 'Mig QA TPC');
  assert.equal(connectorLabel('   '), null);
  assert.equal(connectorLabel(null), null);
  assert.equal(connectorLabel('n'.repeat(500))?.length, 120);
});

test('an organisation with some enabled projects is enabled', () => {
  const status = mapOrgConnector({ linkedSites: 42, enabledSites: 38 });
  assert.equal(status.state, 'enabled');
  assert.equal(status.linkedSites, 42);
  assert.equal(status.enabledSites, 38);
});

test('an organisation whose projects are all off is disabled', () => {
  assert.equal(
    mapOrgConnector({ linkedSites: 3, enabledSites: 0 }).state,
    'disabled',
  );
});

test('an organisation with no projects at all is unlinked', () => {
  assert.equal(
    mapOrgConnector({ linkedSites: 0, enabledSites: 0 }).state,
    'unlinked',
  );
  assert.equal(mapOrgConnector(undefined).state, 'unlinked');
});
