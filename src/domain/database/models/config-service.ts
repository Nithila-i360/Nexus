import { Schema, type InferSchemaType, type Model } from 'mongoose';
import {
  options,
  scopedConnection,
  tenantDatabaseName,
  type WithId,
} from '../shared';

/** Same cluster, same connection as `dtvd_core` — reached with `useDb()` like
 *  `dtvd_employee` and `dtvd_iot`. Verified 2026-10-18 against igs-qa: the URI
 *  entered at `/connect` lists and reads `dtvd_config_service`, so the
 *  configuration service needs no second connection and no second URI. */
const CONFIG_DATABASE_NAME =
  process.env.CONFIG_DATABASE_NAME ?? tenantDatabaseName('config_service');

/**
 * One setting of the configuration service, at one scope.
 *
 * Confirmed against igs-qa on 2026-10-18 (233 rows, 21 distinct keys):
 *
 * - `value` is **always** a string, whatever the logical type. Booleans are
 *   the text `"true"`/`"false"`; timestamps are ISO text. Nothing is stored
 *   JSON-encoded.
 * - `scopePath` is the row's identity (the unique index is
 *   `{organization, key, scopePath}`) and what this app matches scope on:
 *   `""` (global), `organization:<id>`, `organization:<id>/site:<id>`, and by
 *   the same pattern `…/site:<id>/gate:<id>` for a gate. No gate row existed
 *   in igs-qa on 2026-10-30; the gate form is the agreed convention.
 * - `scopeDepth` and `scope` mirror the path (0 to 2 so far) and are kept in
 *   the schema but no longer read. They agreed with `scopePath` on all but one
 *   QA row, a hand-typed path with a stray space.
 * - `scope` ids are plain strings, not ObjectIds, and are not always *valid*
 *   ObjectIds: a handful of hand-written rows carry truncated ids (e.g.
 *   `68411f1e17c`) that match no real organisation. Those rows simply
 *   resolve for nobody, which is the correct outcome.
 * - The top-level `organization` is a denormalised owner and was confirmed to
 *   **disagree** with the `scopePath` organisation on some rows, so no scope
 *   match goes through this field.
 * - `validity` is a duration string (`1d`, `30d`, `540s`, `2s`). It is *not*
 *   an expiry window: measured against `updatedAt`, 232 of the 233 rows would
 *   already be "expired", including the live HammerTech settings. It is read
 *   here as a cache-TTL hint and never used to filter rows — see
 *   `src/domain/configuration/resolve.ts`.
 * - `isSecure` marks a secure value, but it is **not** sufficient on its own:
 *   `HAMMERTECH_PASSWORD` is stored with `isSecure: false`. The domain layer
 *   applies a credential denylist on top of it.
 */
const configSchema = new Schema(
  {
    key: { type: String, required: true },
    value: String,
    scopeDepth: { type: Number, required: true },
    scopePath: String,
    scope: {
      organization: String,
      site: String,
    },
    organization: Schema.Types.ObjectId,
    isSecure: Boolean,
    validity: String,
  },
  options('configs'),
);
export type ConfigDoc = WithId<InferSchemaType<typeof configSchema>>;

export const configDatabaseSchemas = { Config: configSchema } as const;

export interface ConfigDocMap {
  Config: ConfigDoc;
}
export type ConfigModelName = keyof ConfigDocMap;

export function configDatabaseModel<Name extends ConfigModelName>(
  name: Name,
): Model<ConfigDocMap[Name]> {
  const connection = scopedConnection(CONFIG_DATABASE_NAME);
  return (
    connection.models[name] ??
    connection.model(name, configDatabaseSchemas[name])
  );
}
