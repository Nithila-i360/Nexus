import { describe, expect, test } from 'vitest';
import {
  compareGroupCopy,
  checkGroupCopies,
  summarizeGroupCopies,
  type GroupCopyDoc,
  type GroupCopyRead,
  type GroupValues,
} from './compare';
import { GROUP_SYNC_COPIES, groupCopyProjection } from './copies';

const ORG = '68411f1e17c25ba3aca7d513';
const OTHER_ORG = '6a7c5ff950b369c9bba18a26';

const core: GroupValues = {
  name: 'Site admins',
  kind: 'STATIC',
  include: 'MANUAL',
  organization: ORG,
  key: 'site-admins',
  description: 'Admins for the site',
};

/** A copy doc whose organisation is an ObjectId-like ref, as in most services. */
const copyDoc = (overrides: GroupCopyDoc = {}): GroupCopyDoc => ({
  ...core,
  organization: { toHexString: () => ORG },
  ...overrides,
});

const ALL_FIELDS = [
  'name',
  'kind',
  'include',
  'organization',
  'key',
  'description',
] as const;

describe('compareGroupCopy', () => {
  test('returns no mismatches when every field matches', () => {
    expect(compareGroupCopy(core, ALL_FIELDS, copyDoc())).toEqual([]);
  });

  test('reports each differing field with both values', () => {
    const mismatches = compareGroupCopy(
      core,
      ALL_FIELDS,
      copyDoc({
        name: 'Site Admin',
        kind: 'DYNAMIC',
        organization: OTHER_ORG,
        description: '',
      }),
    );
    expect(mismatches).toEqual([
      { field: 'name', sourceValue: 'Site admins', copyValue: 'Site Admin' },
      { field: 'kind', sourceValue: 'STATIC', copyValue: 'DYNAMIC' },
      { field: 'organization', sourceValue: ORG, copyValue: OTHER_ORG },
      {
        field: 'description',
        sourceValue: 'Admins for the site',
        copyValue: '',
      },
    ]);
  });

  test('skips fields whose core value is empty', () => {
    const sparse: GroupValues = {
      name: 'Empty group',
      kind: 'STATIC',
      include: 'MANUAL',
      organization: ORG,
      key: null,
      description: null,
    };
    expect(
      compareGroupCopy(
        sparse,
        ['name', 'key', 'description'],
        copyDoc({ name: 'Empty group' }),
      ),
    ).toEqual([]);
  });

  test('compares an ObjectId ref and a string organisation by their text', () => {
    expect(
      compareGroupCopy(core, ['organization'], copyDoc({ organization: ORG })),
    ).toEqual([]);
  });

  test('an absent optional field on the copy mismatches when core has one', () => {
    const doc = copyDoc();
    delete doc.description;
    expect(compareGroupCopy(core, ['description'], doc)).toEqual([
      {
        field: 'description',
        sourceValue: 'Admins for the site',
        copyValue: '',
      },
    ]);
  });
});

const readCopies = (): GroupCopyRead[] => [
  { key: 'employee', fields: ['name', 'organization'], doc: copyDoc() },
  {
    key: 'analytics',
    fields: ['name', 'organization'],
    doc: copyDoc({ name: 'Old name' }),
  },
  { key: 'opensearch', fields: ['name', 'organization'], doc: null },
  { key: 'broken', fields: ['name'], doc: new Error('read failed') },
];

describe('checkGroupCopies', () => {
  test('labels each copy with its status', () => {
    const [employee, analytics, opensearch, broken] = checkGroupCopies(
      core,
      readCopies(),
    );
    expect(employee.status).toBe('UP_TO_DATE');
    expect(analytics.status).toBe('OUT_OF_DATE');
    expect(analytics.mismatches).toHaveLength(1);
    expect(analytics.mismatches[0].field).toBe('name');
    expect(opensearch.status).toBe('MISSING');
    expect(broken.status).toBe('ERROR');
    expect(broken.error).toBe('read failed');
  });

  test('carries a copy updatedAt through as ISO', () => {
    const [employee] = checkGroupCopies(core, [
      {
        key: 'employee',
        fields: ['name'],
        doc: copyDoc({ updatedAt: new Date('2026-01-02T03:04:05.000Z') }),
      },
    ]);
    expect(employee.updatedAt).toBe('2026-01-02T03:04:05.000Z');
  });

  test('summarises out-of-date, missing and unreadable copies', () => {
    expect(summarizeGroupCopies(checkGroupCopies(core, readCopies()))).toEqual({
      outOfDate: 1,
      missing: 1,
      errors: 1,
    });
  });
});

describe('GROUP_SYNC_COPIES', () => {
  test('skips kind/include for analytics but compares them elsewhere', () => {
    const fields = Object.fromEntries(
      GROUP_SYNC_COPIES.map((copy) => [copy.key, copy.fields]),
    );
    expect(fields.analytics).toEqual([
      'name',
      'organization',
      'key',
      'description',
    ]);
    expect(fields.employee).toContain('kind');
    expect(fields.opensearch).toContain('include');
  });

  test('projects the compared fields plus updatedAt', () => {
    expect(groupCopyProjection(['name', 'organization'])).toEqual({
      name: 1,
      organization: 1,
      updatedAt: 1,
    });
  });
});
