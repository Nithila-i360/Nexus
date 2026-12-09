import { Schema, type InferSchemaType, type Model } from 'mongoose';
import {
  options,
  scopedConnection,
  tenantDatabaseName,
  type WithId,
} from '../shared';

/** Same connection again, via `useDb()`. Verified 2026-10-18 against igs-qa. */
const TPC_DATABASE_NAME =
  process.env.TPC_DATABASE_NAME ??
  process.env.THIRD_PARTY_CONNECTOR_DATABASE_NAME ??
  tenantDatabaseName('third_party_connector');

/**
 * Third Party Connector (TPC) record for a HammerTech-synced worker. Every
 * reference here is a plain string (confirmed against igs-qa-v2) — notably
 * `ig_id`, which is the dtvd_employee `users._id` as a hex string, so it's
 * matched with `user._id.toString()`, never the ObjectId. `createdBy` is
 * TPC's own audit field ("sysUser"), unrelated to the employee user's.
 *
 * An index on `ig_id` is recommended (docs/architecture/02).
 */
const tpcWorkerSchema = new Schema(
  {
    ig_id: { type: String, required: true },
    hammertech_id: String,
    uniqueCode: String,
    /** e.g. "qr" / "pin". */
    internalIdentifier: String,
    status: String,
    organization: String,
    tenant: String,
    first: String,
    last: String,
    email: String,
    mobile: String,
    phone: String,
    /** HammerTech's signed S3 URL — compare its path only, the query string changes. */
    profilePhoto: Schema.Types.Mixed,
    /** HammerTech's own last-modified time for the worker. */
    lastModifiedDate: Date,
    createdBy: String,
    updatedBy: String,
  },
  options('workers'),
);
export type TpcWorkerDoc = WithId<InferSchemaType<typeof tpcWorkerSchema>>;

/**
 * A HammerTech access key as TPC holds it. Unlike `workers.ig_id`, this
 * `ig_id` is an **ObjectId** — the dtvd_employee `accesskeys._id` it was
 * synced to. `type` is the employee `kind` (incl. the misspelled
 * "EMERGENCY_RELESE"); `legibleKey` is HammerTech's credential label
 * ("qr", "pin") for QR keys and the card number for ACCESS keys.
 * `keyType`, `position` and `identifier` are HammerTech's own details.
 *
 * Indexes on `user` and `ig_id` are recommended (docs/architecture/02).
 */
const tpcAccessKeySchema = new Schema(
  {
    ig_id: Schema.Types.ObjectId,
    user: { type: Schema.Types.ObjectId, required: true },
    type: String,
    keyType: String,
    legibleKey: String,
    /** HammerTech-only, display as-is; shapes not confirmed. */
    position: Schema.Types.Mixed,
    identifier: Schema.Types.Mixed,
    /** Should equal `workers.hammertech_id` for the same worker. */
    worker_hammertechId: String,
  },
  options('accesskeys'),
);
export type TpcAccessKeyDoc = WithId<
  InferSchemaType<typeof tpcAccessKeySchema>
>;

/**
 * A HammerTech worker's assignment to a project as TPC holds it. Every
 * reference is a string: `worker` is the dtvd_employee `users._id` (not the
 * TPC worker's), `project` is the IronGate site `_id` (shared by
 * dtvd_employee.sites and dtvd_core.sites), `ig_id` is the dtvd_employee
 * `assignments._id` — null when the sync job failed before creating it.
 *
 * `originData` (the raw HammerTech payload, with signed S3 URLs) and `hash`
 * are deliberately not declared: never select them.
 *
 * Indexes on `worker` and `ig_id` are recommended (docs/architecture/02).
 */
const tpcAssignmentSchema = new Schema(
  {
    ig_id: String,
    worker: { type: String, required: true },
    project: String,
    employer: String,
    jobTitle: String,
    organization: String,
    status: Boolean,
    /** The TPC sync job's outcome, e.g. "success" / "errored". */
    jobStatus: String,
    /** The sync job's error when `jobStatus` is "errored"; shape varies. */
    error: Schema.Types.Mixed,
    deactivatedBy: String,
    signInBlocked: Boolean,
    htApproved: Boolean,
    employerStatus: Schema.Types.Mixed,
    note: String,
    // TODO: confirm with the team what `disabled` means for IGT.
    disabled: Boolean,
    disabled_hammertechId: String,
    hammertech_id: String,
    /** HammerTech's own last-modified time for the assignment. */
    lastModifiedDate: Date,
  },
  options('assignments'),
);
export type TpcAssignmentDoc = WithId<
  InferSchemaType<typeof tpcAssignmentSchema>
>;

/**
 * A HammerTech project linked to an IronGate site: at most one per site.
 * This is the authoritative source of a site's TPC status — a site is *not*
 * connected merely because it carries a HammerTech-flavoured custom field
 * such as `hammertech_legibleKey_customfield`.
 *
 * Confirmed against igs-qa on 2026-10-18 (42 projects): every reference is
 * a plain **string**, not an ObjectId — `organization` is a `dtvd_core`
 * organisation id and `ig_siteId` a `dtvd_core` site id, both stored as hex
 * text, so filters must pass strings. `ht_projectId` is HammerTech's
 * project UUID (an identifier, not a credential). `timezone`,
 * `consolidate_check_in`, `workerIntegrity` and `preStartConfig` may be
 * missing or null.
 *
 * An index on `ig_siteId` is recommended (docs/architecture/02).
 */
const tpcProjectSchema = new Schema(
  {
    ig_siteId: String,
    ht_projectId: String,
    organization: String,
    name: String,
    enabled: Boolean,
    workerSyncEnabled: Boolean,
    timezone: String,
    consolidate_check_in: Boolean,
    /** Shape not confirmed; display as-is. */
    workerIntegrity: Schema.Types.Mixed,
    /** See `TpcPreStartConfig`. */
    preStartConfig: Schema.Types.Mixed,
  },
  options('projects'),
);
export type TpcProjectDoc = WithId<
  Omit<InferSchemaType<typeof tpcProjectSchema>, 'preStartConfig'> & {
    preStartConfig?: TpcPreStartConfig | null;
  }
>;

/** A project's pre-start check settings, as TPC stores them. */
export interface TpcPreStartConfig {
  active?: boolean | null;
  /** "HH:mm". */
  processStartTime?: string | null;
  /** Days. */
  validTill?: number | null;
  exemption?: boolean | null;
  group?: unknown;
  exemptionGroup?: unknown;
  applyToPairs?: unknown[] | null;
  rejectionMessageTitle?: string | null;
  rejectionMessageDescription?: string | null;
}

export const tpcDatabaseSchemas = {
  Worker: tpcWorkerSchema,
  AccessKey: tpcAccessKeySchema,
  Assignment: tpcAssignmentSchema,
  Project: tpcProjectSchema,
} as const;

export interface TpcDocMap {
  Worker: TpcWorkerDoc;
  AccessKey: TpcAccessKeyDoc;
  Assignment: TpcAssignmentDoc;
  Project: TpcProjectDoc;
}
export type TpcModelName = keyof TpcDocMap;

export function tpcDatabaseModel<Name extends TpcModelName>(
  name: Name,
): Model<TpcDocMap[Name]> {
  const connection = scopedConnection(TPC_DATABASE_NAME);
  return (
    connection.models[name] ?? connection.model(name, tpcDatabaseSchemas[name])
  );
}

/*
 * The connector status reads (`domain/third-party-connector`) use these
 * names. They're the same `Project` model as `tpcDatabaseModel('Project')`:
 * one schema per model name on the connection, so the two can't disagree.
 */
export type ConnectorProjectDoc = TpcProjectDoc;
export type ConnectorDocMap = Pick<TpcDocMap, 'Project'>;
export type ConnectorModelName = keyof ConnectorDocMap;

export function connectorDatabaseModel<Name extends ConnectorModelName>(
  name: Name,
): Model<ConnectorDocMap[Name]> {
  return tpcDatabaseModel(name);
}
