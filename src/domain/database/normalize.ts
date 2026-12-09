import type { Types } from 'mongoose';

/** Shared by every entity normalizer: turn an ObjectId ref into a plain string id. */
export function idString(
  value: Types.ObjectId | string | null | undefined,
): string | undefined {
  return value ? value.toString() : undefined;
}

/** Shared by every entity normalizer: read one `{key,value}` entry out of a `meta` array. */
export function metaValue(
  meta: { key: string; value: string }[] | undefined,
  key: string,
): string | undefined {
  return meta?.find((entry) => entry.key === key)?.value;
}
