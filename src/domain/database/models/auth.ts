import { Schema, type InferSchemaType, type Model } from 'mongoose';
import { options, scopedConnection, type WithId } from '../shared';

const AUTH_DATABASE_NAME = process.env.AUTH_DATABASE_NAME ?? 'dtvd_auth';

/**
 * Only the display fields of the auth service's `accounts` — credentials
 * (`password`, `cipherIv`) are deliberately not in the schema, so a query
 * can never return them. `identity` is the UUID other services store as
 * `createdBy`; `_id` is a different, 24-hex id.
 */
const accountSchema = new Schema(
  {
    name: String,
    email: String,
    identity: { type: String, required: true },
    status: String,
  },
  options('accounts'),
);
export type AccountDoc = WithId<InferSchemaType<typeof accountSchema>>;

export const authDatabaseSchemas = { Account: accountSchema } as const;

export interface AuthDocMap {
  Account: AccountDoc;
}
export type AuthModelName = keyof AuthDocMap;

export function authDatabaseModel<Name extends AuthModelName>(
  name: Name,
): Model<AuthDocMap[Name]> {
  const connection = scopedConnection(AUTH_DATABASE_NAME);
  return (
    connection.models[name] ?? connection.model(name, authDatabaseSchemas[name])
  );
}
