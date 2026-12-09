import { getActiveConnection } from '@/server/database/connection';
import { Schema, Types } from 'mongoose';

/** Real shape everywhere `meta` shows up (confirmed against igs-qa-v2, all 3 databases): {key,value,status,...}. */
export interface MetaEntryDoc {
  _id?: Types.ObjectId;
  key: string;
  value: string;
  status?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export const metaEntrySchema = new Schema<MetaEntryDoc>(
  { key: String, value: String, status: Boolean },
  { timestamps: true },
);

/** `InferSchemaType` only covers a schema's own fields — `_id` is added by the Model/Document layer, not the schema. Every doc type needs this. */
export type WithId<T> = T & { _id: Types.ObjectId };

export const auditFields = {
  createdBy: String,
  updatedBy: String,
  schemaVersion: Number,
  _version: Number,
  meta: [metaEntrySchema],
};

/** `as const` matters: without it `timestamps` widens to `boolean` and Mongoose's `InferSchemaType` can no longer prove `createdAt`/`updatedAt` exist. */
export const options = (collection: string) =>
  ({
    collection,
    timestamps: true,
    strict: true,
    minimize: false,
  }) as const;

function connection() {
  const active = getActiveConnection();
  if (!active) throw new Error('Database connection is not available');
  return active;
}

/** The IronGate tenant ("DtVd", the only one today; override with DATABASE_TENANT). */
export const databaseTenant = () => process.env.DATABASE_TENANT ?? 'DtVd';

/**
 * A tenant's database for one service, e.g. `dtvd_analytics` for tenant
 * "DtVd".
 */
export const tenantDatabaseName = (
  service: string,
  tenant = databaseTenant(),
) => `${tenant.toLowerCase()}_${service}`;

export function scopedConnection(dbName: string) {
  return connection().useDb(dbName, { useCache: true });
}
