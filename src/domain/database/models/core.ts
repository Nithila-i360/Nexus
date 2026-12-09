import { Schema, Types, type InferSchemaType, type Model } from 'mongoose';
import {
  auditFields,
  options,
  scopedConnection,
  tenantDatabaseName,
  type MetaEntryDoc,
  type WithId,
} from '../shared';

const CORE_DATABASE_NAME =
  process.env.CORE_DATABASE_NAME ?? tenantDatabaseName('core');

/** `.lean()` returns plain arrays of plain objects; Mongoose's own inference wraps subdocument arrays in `DocumentArray`/`Subdocument`, which `.lean()` never actually returns. Override just those fields. */
type WithMeta<T> = Omit<T, 'meta'> & { meta: MetaEntryDoc[] };

const organisationSchema = new Schema(
  {
    name: { type: String, required: true },
    ticker: { type: String, required: true },
    tenant: String,
    branding: Schema.Types.Mixed,
    description: String,
    ...auditFields,
  },
  options('organizations'),
);
export type OrganisationDoc = WithId<
  WithMeta<InferSchemaType<typeof organisationSchema>>
>;

const siteSchema = new Schema(
  {
    name: { type: String, required: true },
    alternateName: String,
    description: String,
    organization: {
      type: Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    /** Ref to Tag; never embedded (confirmed against igs-qa-v2). */
    tags: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
    status: { type: Boolean, required: true },
    timezone: { type: String, required: true },
    visitorEnable: { type: Boolean, required: true },
    irongateIntegration: { type: Boolean, required: true },
    signinAppIntegration: { type: Boolean, required: true },
    consolidate_check_in: { type: Boolean, required: true },
    automaticQrGenerate: { type: Boolean, required: true },
    checkisSignInBlocked: Boolean,
    triggerEvacFromVanguard: Boolean,
    triggerEvacFromIrongate: Boolean,
    hammertech_legibleKey_customfield: Boolean,
    automaticEmergencyShutOffOverride: { type: Boolean, required: true },
    automaticEmergencyShutOffTime: Number,
    location: { city: String, state: String, country: String },
    ...auditFields,
  },
  options('sites'),
);
export type SiteDoc = WithId<WithMeta<InferSchemaType<typeof siteSchema>>>;

const gateSchema = new Schema(
  {
    name: { type: String, required: true },
    description: String,
    organization: {
      type: Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    site: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    status: { type: Boolean, required: true },
    integration: { type: Boolean, required: true },
    parentStatus: { type: Boolean, required: true },
    ...auditFields,
  },
  options('gates'),
);
export type GateDoc = WithId<WithMeta<InferSchemaType<typeof gateSchema>>>;

const deviceSchema = new Schema(
  {
    name: { type: String, required: true },
    kind: { type: String, required: true },
    brand: String,
    serialNo: { type: String, required: true },
    organization: {
      type: Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    paired: [{ type: Schema.Types.ObjectId, ref: 'Pair' }],
    status: { type: Boolean, required: true },
    supportedAccessTypes: [String],
    accessControllerIp: String,
    doorProfile: String,
    thingName: String,
    /** Confirmed in QA raw data (2026-09-24), not on every device. */
    isFingerprintCapable: Boolean,
    ...auditFields,
  },
  options('devices'),
);
export type DeviceDoc = WithId<WithMeta<InferSchemaType<typeof deviceSchema>>>;

/** Confirmed against real data: `restrictOnly*` is on every row; `allowOnly*` only appears on ~15 newer ones — distinct fields, not a rename. Left as-is; deciding their semantics is a domain-layer call, not this layer's. */
const pairAclEntrySchema = new Schema(
  {
    kind: { type: String, required: true },
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    active: { type: Boolean, required: true },
    order: Number,
    restrictOnlyEntry: { type: Boolean, required: true },
    restrictOnlyExit: { type: Boolean, required: true },
    allowOnlyEntry: Boolean,
    allowOnlyExit: Boolean,
    systemLock: Boolean,
    rejectionMessageTitle: String,
    rejectionMessageDescription: String,
    createdBy: String,
    updatedBy: String,
    meta: [Schema.Types.Mixed],
  },
  { timestamps: true },
);
export type PairAclEntryDoc = WithMeta<
  InferSchemaType<typeof pairAclEntrySchema>
>;

const pairSchema = new Schema(
  {
    organization: {
      type: Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    site: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    gate: { type: Schema.Types.ObjectId, ref: 'Gate', required: true },
    device: { type: Schema.Types.ObjectId, ref: 'Device' },
    entry: { type: Schema.Types.ObjectId, ref: 'Device' },
    exit: { type: Schema.Types.ObjectId, ref: 'Device' },
    entryLabel: String,
    exitLabel: String,
    ACL: { type: [pairAclEntrySchema], required: true },
    systemACL: [pairAclEntrySchema],
    active: { type: Boolean, required: true },
    parentStatus: { type: Boolean, required: true },
    skipSync: { type: Boolean, required: true },
    doorProfile: String,
    legacy: { type: Boolean, required: true },
    ovpnRef: String,
    rmsRef: String,
    rpiClientId: String,
    /** Newer rows (confirmed 2025-09-30+ in igs-qa-v2) carry the pair's type here instead of in `meta`. */
    pairType: String,
    pairStatus: String,
    /** Same newer rows: separate FR device refs from `entry`/`exit`. */
    frEntry: { type: Schema.Types.ObjectId, ref: 'Device' },
    frExit: { type: Schema.Types.ObjectId, ref: 'Device' },
    /** Same newer rows: separate HAC device ref from `device`. */
    hacDevice: { type: Schema.Types.ObjectId, ref: 'Device' },
    ...auditFields,
  },
  options('pairs'),
);
export type PairDoc = WithId<
  WithMeta<
    Omit<InferSchemaType<typeof pairSchema>, 'ACL' | 'systemACL'> & {
      ACL: PairAclEntryDoc[];
      systemACL?: PairAclEntryDoc[];
    }
  >
>;

const groupSchema = new Schema(
  {
    name: { type: String, required: true },
    kind: { type: String, required: true },
    include: { type: String, required: true },
    organization: {
      type: Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    key: String,
    description: String,
    ...auditFields,
  },
  options('groups'),
);
export type GroupDoc = WithId<WithMeta<InferSchemaType<typeof groupSchema>>>;

const tagSchema = new Schema(
  {
    label: { type: String, required: true },
    type: { type: String, required: true },
    parent: String,
  },
  options('tags'),
);
export type TagDoc = WithId<InferSchemaType<typeof tagSchema>>;

const thingSchema = new Schema(
  {
    name: { type: String, required: true },
    batchCode: { type: String, required: true },
    serialNo: { type: String, required: true },
    status: { type: String, required: true },
    attributes: [{ key: String, value: String }],
    ...auditFields,
  },
  options('things'),
);
export type ThingAttributeDoc = { key?: string; value?: string };
export type ThingDoc = WithId<
  WithMeta<
    Omit<InferSchemaType<typeof thingSchema>, 'attributes'> & {
      attributes: ThingAttributeDoc[];
    }
  >
>;

const certificateSchema = new Schema(
  {
    name: { type: String, required: true },
    status: { type: String, required: true },
    /** Genuinely inconsistent in production: legacy rows embed the full Thing doc, newer rows store a bare ref. */
    thing: { type: Schema.Types.Mixed, required: true },
    certificateArn: { type: String, required: true },
    certificateZipKey: String,
    deviceCertificateUrl: String,
    privateKeyUrl: String,
    ...auditFields,
  },
  options('certificates'),
);
export type CertificateDoc = WithId<
  WithMeta<
    Omit<InferSchemaType<typeof certificateSchema>, 'thing'> & {
      thing: Types.ObjectId | (Partial<ThingDoc> & { _id: Types.ObjectId });
    }
  >
>;

export const coreDatabaseSchemas = {
  Organisation: organisationSchema,
  Site: siteSchema,
  Gate: gateSchema,
  Device: deviceSchema,
  Pair: pairSchema,
  Group: groupSchema,
  Tag: tagSchema,
  Thing: thingSchema,
  Certificate: certificateSchema,
} as const;

export interface CoreDocMap {
  Organisation: OrganisationDoc;
  Site: SiteDoc;
  Gate: GateDoc;
  Device: DeviceDoc;
  Pair: PairDoc;
  Group: GroupDoc;
  Tag: TagDoc;
  Thing: ThingDoc;
  Certificate: CertificateDoc;
}
export type CoreModelName = keyof CoreDocMap;

export function coreDatabaseModel<Name extends CoreModelName>(
  name: Name,
): Model<CoreDocMap[Name]> {
  const connection = scopedConnection(CORE_DATABASE_NAME);
  return (
    connection.models[name] ?? connection.model(name, coreDatabaseSchemas[name])
  );
}
