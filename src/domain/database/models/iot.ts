import { Schema, type InferSchemaType, type Model } from 'mongoose';
import { options, scopedConnection, type WithId } from '../shared';

const IOT_DATABASE_NAME = process.env.IOT_DATABASE_NAME ?? 'dtvd_iot';

/**
 * Raw device/gate hardware events. Confirmed against igs-qa-v2: every
 * reference field here (`gate`, `site`, `device`, `entry`, `exit`, `user`)
 * is a plain string, never a real Mongo ObjectId — the IoT pipeline writes
 * these as opaque id strings, not typed refs. `_id` is shared 1:1 with
 * dtvd_employee's own `actions` collection (see employee.ts's ActionDoc
 * doc comment) — that's the join key across the two databases.
 */
const deviceEventSchema = new Schema(
  {
    gate: { type: String, required: true },
    site: { type: String, required: true },
    device: { type: String, required: true },
    user: { type: String, required: true },
    entry: String,
    exit: String,
    direction: { type: String, required: true },
    /** Not present on every row (confirmed: ~82% in a 500-doc sample). */
    type: String,
    /** ACL-group key when the access was granted via one. */
    key: { type: String, required: true },
    eventId: { type: String, required: true },
    time: { type: Date, required: true },
  },
  options('actions'),
);
export type DeviceEventDoc = WithId<InferSchemaType<typeof deviceEventSchema>>;

export const iotDatabaseSchemas = {
  DeviceEvent: deviceEventSchema,
} as const;

export interface IotDocMap {
  DeviceEvent: DeviceEventDoc;
}
export type IotModelName = keyof IotDocMap;

export function iotDatabaseModel<Name extends IotModelName>(
  name: Name,
): Model<IotDocMap[Name]> {
  const connection = scopedConnection(IOT_DATABASE_NAME);
  return (
    connection.models[name] ?? connection.model(name, iotDatabaseSchemas[name])
  );
}
