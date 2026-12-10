import { Schema, type InferSchemaType, type Model } from 'mongoose';
import {
  auditFields,
  options,
  scopedConnection,
  tenantDatabaseName,
  type MetaEntryDoc,
  type WithId,
} from '../shared';

export const EMPLOYEE_DATABASE_NAME =
  process.env.EMPLOYEE_DATABASE_NAME ?? tenantDatabaseName('employee');

/** `.lean()` returns plain arrays of plain objects; override what Mongoose's own inference gets wrong for subdocument arrays. */
type WithMeta<T> = Omit<T, 'meta'> & { meta: MetaEntryDoc[] };

const userSchema = new Schema(
  {
    fullName: { type: String, required: true },
    profilePhoto: Schema.Types.Mixed,
    employeeID: String,
    /** dtvd_core's Organisation _id — cross-database ref, can't `.populate()` across connections. */
    organization: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, required: true },
    /** Sync source label (e.g. "IGS"), distinct from `type`. */
    originator: { type: String, required: true },
    /** "USER" — the actual worker/record type field. */
    type: { type: String, required: true },
    contact: Schema.Types.Mixed,
    parentStatus: { type: Boolean, required: true },
    local: { type: Boolean, required: true },
    primaryPerson: { type: Boolean, required: true },
    roles: [Schema.Types.Mixed],
    ...auditFields,
  },
  options('users'),
);
export type UserDoc = WithId<WithMeta<InferSchemaType<typeof userSchema>>>;

const employerSchema = new Schema(
  {
    name: { type: String, required: true },
    description: String,
    status: { type: Boolean, required: true },
    organization: { type: Schema.Types.ObjectId, required: true },
    ...auditFields,
  },
  options('employers'),
);
export type EmployerDoc = WithId<
  WithMeta<InferSchemaType<typeof employerSchema>>
>;

const assignmentSchema = new Schema(
  {
    role: String,
    /** Genuinely inconsistent in production: ObjectId, bare string, or a full embedded User snapshot — confirmed against igs-qa-v2. */
    user: Schema.Types.Mixed,
    site: { type: Schema.Types.ObjectId },
    employer: Schema.Types.ObjectId,
    organization: { type: Schema.Types.ObjectId, required: true },
    jobRole: Schema.Types.ObjectId,
    /** e.g. USER_SITE_EMPLOYER / EMPLOYER_SITE / USER_EMPLOYER. */
    kind: { type: String, required: true },
    status: { type: Boolean, required: true },
    parentStatus: { type: Boolean, required: true },
    lastEnabledAt: { type: Date, required: true },
    ...auditFields,
  },
  options('assignments'),
);
export type AssignmentDoc = WithId<
  WithMeta<InferSchemaType<typeof assignmentSchema>>
>;

/** dtvd_employee's own denormalized `sites` — a narrower mirror of dtvd_core's Site, kept here so assignment/action lookups don't need a cross-database join. */
const siteSchema = new Schema(
  {
    name: { type: String, required: true },
    alternateName: String,
    organization: { type: Schema.Types.ObjectId, required: true },
    status: { type: Boolean, required: true },
    timezone: { type: String, required: true },
    description: { type: String, required: true },
    visitorEnable: { type: Boolean, required: true },
    irongateIntegration: { type: Boolean, required: true },
    signinAppIntegration: { type: Boolean, required: true },
    consolidate_check_in: { type: Boolean, required: true },
    automaticEmergencyShutOffOverride: { type: Boolean, required: true },
    automaticEmergencyShutOffTime: Number,
    ...auditFields,
  },
  options('sites'),
);
export type EmployeeSiteDoc = WithId<
  WithMeta<InferSchemaType<typeof siteSchema>>
>;

/** Resolves an assignment/action row's `jobRole` id to a display name; see Assignment's doc comment. */
const jobRoleSchema = new Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    organization: { type: Schema.Types.ObjectId, required: true },
  },
  options('jobroles'),
);
export type JobRoleDoc = WithId<InferSchemaType<typeof jobRoleSchema>>;

/**
 * The authoritative check-in/check-out log — reads `actions`.
 *
 * `device` is intentionally a plain string (confirmed against igs-qa-v2, not
 * an ObjectId) — it's actually a `pairs` id from dtvd_core. The real device
 * has to be cross-referenced from the IoT database's own `actions`
 * collection (see DeviceEvent) by matching this document's own `_id` — the
 * two collections share `_id` values one-to-one, confirmed against a real
 * sample row from each.
 */
const actionSchema = new Schema(
  {
    organization: { type: Schema.Types.ObjectId, required: true },
    site: { type: Schema.Types.ObjectId, required: true },
    gate: { type: Schema.Types.ObjectId, required: true },
    device: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, required: true },
    kind: { type: String, required: true },
    userType: { type: String, required: true },
    employer: Schema.Types.ObjectId,
    jobRole: Schema.Types.ObjectId,
    assignment: { type: Schema.Types.ObjectId, required: true },
    /** ACL-group key when the access was granted via one; not every row has one. */
    key: Schema.Types.ObjectId,
    time: { type: Date, required: true },
  },
  options('actions'),
);
export type ActionDoc = WithId<WithMeta<InferSchemaType<typeof actionSchema>>>;

/**
 * A worker's state-change log (`userstates`) — one row per user-record
 * event (e.g. "User details have been updated."), distinct from the
 * check-in/check-out log above (Action). `userObj` is an embedded snapshot
 * of that worker's own record at the time of the event (not a live
 * reference), shape varies across rows — kept loose on purpose.
 */
const userStateSchema = new Schema(
  {
    organization: { type: Schema.Types.ObjectId, required: true },
    user: { type: Schema.Types.ObjectId, required: true },
    action: { type: String, required: true },
    parent: Schema.Types.ObjectId,
    top: { type: Boolean, required: true },
    userObj: Schema.Types.Mixed,
  },
  options('userstates'),
);
export type UserStateDoc = WithId<InferSchemaType<typeof userStateSchema>>;

/**
 * Worker <-> ACL-group membership (`usergroups`). `kind` is mostly
 * `VISITOR` in production (public registration) — only `kind === 'USER'`
 * rows are real staff/worker group membership. `fullName` is a
 * denormalized snapshot, kept for display without an extra `users` lookup.
 */
const userGroupSchema = new Schema(
  {
    kind: { type: String, required: true },
    user: Schema.Types.ObjectId,
    group: Schema.Types.ObjectId,
    organization: Schema.Types.ObjectId,
    fullName: String,
  },
  options('usergroups'),
);
export type UserGroupDoc = WithId<InferSchemaType<typeof userGroupSchema>>;

/**
 * The employee service's copy of an ACL group (`groups`), mirrored from
 * `dtvd_core.groups` with the same `_id`. The portal reads group definitions
 * from here so it shows what the employee service holds; `completedCount`
 * exists only on this copy.
 */
const employeeGroupSchema = new Schema(
  {
    name: { type: String, required: true },
    kind: { type: String, required: true },
    include: { type: String, required: true },
    organization: { type: Schema.Types.ObjectId, required: true },
    key: String,
    description: String,
    completedCount: Number,
    ...auditFields,
  },
  options('groups'),
);
export type EmployeeGroupDoc = WithId<
  WithMeta<InferSchemaType<typeof employeeGroupSchema>>
>;

/**
 * A worker's access credentials (`accesskeys`): cards, temporary passes,
 * emergency releases and fingerprints. `qr` (token, qrText, imageKey) and
 * `fingerPrintData.encoding` are secrets and deliberately not in this
 * schema — never select them. `availableFrom`/`availableTo` are ISO
 * strings, not Dates. `kind` "EMERGENCY_RELESE" is misspelled in the data.
 */
const accessKeySchema = new Schema(
  {
    organization: { type: Schema.Types.ObjectId, required: true },
    user: { type: Schema.Types.ObjectId, required: true },
    kind: { type: String, required: true },
    legibleKey: String,
    signature: String,
    status: String,
    parentStatus: Boolean,
    availableFrom: String,
    availableTo: String,
    /** Ref to another collection; not populated. */
    key: Schema.Types.ObjectId,
    deleted: Boolean,
    /** FINGER_PRINT only — just the enrolment time, never the encoding. */
    fingerPrintData: new Schema({ createdAt: Date }, { _id: false }),
    ...auditFields,
  },
  options('accesskeys'),
);
export type AccessKeyDoc = WithId<
  WithMeta<InferSchemaType<typeof accessKeySchema>>
>;

export const employeeDatabaseSchemas = {
  User: userSchema,
  Employer: employerSchema,
  Assignment: assignmentSchema,
  Site: siteSchema,
  JobRole: jobRoleSchema,
  Action: actionSchema,
  UserState: userStateSchema,
  UserGroup: userGroupSchema,
  Group: employeeGroupSchema,
  AccessKey: accessKeySchema,
} as const;

export interface EmployeeDocMap {
  User: UserDoc;
  Employer: EmployerDoc;
  Assignment: AssignmentDoc;
  Site: EmployeeSiteDoc;
  JobRole: JobRoleDoc;
  Action: ActionDoc;
  UserState: UserStateDoc;
  UserGroup: UserGroupDoc;
  Group: EmployeeGroupDoc;
  AccessKey: AccessKeyDoc;
}
export type EmployeeModelName = keyof EmployeeDocMap;

export function employeeDatabaseModel<Name extends EmployeeModelName>(
  name: Name,
): Model<EmployeeDocMap[Name]> {
  const connection = scopedConnection(EMPLOYEE_DATABASE_NAME);
  return (
    connection.models[name] ??
    connection.model(name, employeeDatabaseSchemas[name])
  );
}
