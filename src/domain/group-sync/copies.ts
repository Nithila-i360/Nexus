import type { GroupFieldKey } from './compare';

/**
 * Every service holding a copy of an ACL group, in data-flow order
 * (core → employee → the rest), with the fields that copy stores. `service`
 * is the database name without the tenant prefix. To add a copy, add a row.
 *
 * `rdat` and `fatigue` hold only subsets of the groups (696 / 1136 of ~1188
 * in QA), so they are left out: their `MISSING` rows would be expected noise.
 * Both also omit `kind`/`include`; rdat stores `organization` as a string.
 */
export const GROUP_SYNC_COPIES = [
  {
    key: 'employee',
    label: 'Employee',
    service: 'employee',
    fields: ['name', 'kind', 'include', 'organization', 'key', 'description'],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    service: 'analytics',
    fields: ['name', 'organization', 'key', 'description'],
  },
  {
    key: 'opensearch',
    label: 'OpenSearch',
    service: 'opensearch_v2',
    fields: ['name', 'kind', 'include', 'organization', 'key', 'description'],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  service: string;
  fields: readonly GroupFieldKey[];
}[];

export type GroupSyncCopyKey = (typeof GROUP_SYNC_COPIES)[number]['key'];

export const GROUP_COPY_LABELS = Object.fromEntries(
  GROUP_SYNC_COPIES.map((copy) => [copy.key, copy.label]),
) as Record<GroupSyncCopyKey, string>;

/** Lean projection for one copy: its compared fields plus `updatedAt`. */
export function groupCopyProjection(fields: readonly GroupFieldKey[]) {
  return Object.fromEntries(
    [...new Set<string>([...fields, 'updatedAt'])].map((field) => [field, 1]),
  );
}
