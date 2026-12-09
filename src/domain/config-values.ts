import 'server-only';
import {
  configDatabaseModel,
  type ConfigDoc,
} from '@/domain/database/models/config-service';

/**
 * Minimal config-service reader until P1-X3 replaces it: the values of
 * `keys` at exactly `scopePath` (no inheritance from wider scopes). Only
 * the exact key names asked for are read, so a malformed key never
 * counts. Keys with no document are absent from the result. Values may be
 * secrets: never log or return them to the client.
 */
export async function getConfigValues(
  scopePath: string,
  keys: readonly string[],
): Promise<Map<string, string>> {
  const rows = await configDatabaseModel('Config')
    .find({ scopePath, key: { $in: [...keys] } })
    .select({ key: 1, value: 1, updatedAt: 1 })
    // Oldest first, so a duplicate key ends on its newest value.
    .sort({ updatedAt: 1 })
    .lean<ConfigDoc[]>()
    .exec();
  const values = new Map<string, string>();
  for (const row of rows)
    if (typeof row.value === 'string') values.set(row.key, row.value);
  return values;
}
