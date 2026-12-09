import { FIELD_CHECKS, type FieldKey } from './compare';

const NAME_AND_CONTACT: FieldKey[] = [
  'first',
  'last',
  'employeeID',
  'status',
  'organization',
  'email',
  'mobile',
  'phone',
];

/**
 * Every service holding a copy of a HammerTech worker, in data-flow order
 * (TPC → employee → the rest), with the fields that copy stores. `service`
 * is the database name without the tenant prefix. To add a copy, add a row.
 */
export const SYNC_COPIES = [
  {
    key: 'employee',
    label: 'Employee',
    service: 'employee',
    // Only the employee service stores the photo's source URL.
    fields: [...NAME_AND_CONTACT, 'profilePhoto'],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    service: 'analytics',
    fields: NAME_AND_CONTACT,
  },
  {
    key: 'opensearch',
    label: 'OpenSearch',
    service: 'opensearch_v2',
    fields: NAME_AND_CONTACT,
  },
  { key: 'rdat', label: 'RDAT', service: 'rdat', fields: NAME_AND_CONTACT },
  {
    key: 'fatigue',
    label: 'Fatigue',
    service: 'fatigue',
    fields: ['fullName', 'status', 'organization'],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  service: string;
  fields: readonly FieldKey[];
}[];

export type SyncCopyKey = (typeof SYNC_COPIES)[number]['key'];

export const EMPLOYEE_COPY: SyncCopyKey = 'employee';

export const COPY_LABELS = Object.fromEntries(
  SYNC_COPIES.map((copy) => [copy.key, copy.label]),
) as Record<SyncCopyKey, string>;

/** Lean projection for one copy: only its compared fields, plus updatedAt for display. */
export function copyProjection(fields: readonly FieldKey[]) {
  const paths = fields.flatMap((field) => FIELD_CHECKS[field].paths);
  return Object.fromEntries(
    [...new Set([...paths, 'updatedAt'])].map((path) => [path, 1]),
  );
}
