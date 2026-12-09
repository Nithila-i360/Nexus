import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Model, Types } from 'mongoose';

/**
 * Signed keyset cursors, shared by every paginated list.
 *
 * - Keyset, never `skip`: a page is "rows past (value, _id)" on the sort
 *   field, so any depth costs the same given an index on
 *   `{ parentRef, field, _id }`.
 * - The token is `base64url(payload).base64url(hmac)`. The HMAC covers a
 *   caller-chosen `scope` (list + parent + filters), so a cursor can't be
 *   replayed on another list or filter. A bad, foreign or tampered token
 *   decodes to `null`, which means page 1 — user input never reaches a
 *   query operator.
 * - The key is per process (on globalThis so dev HMR keeps it); a restart
 *   just sends open cursors back to page 1.
 *
 * No runtime imports beyond node:crypto, so `node --test` can load this
 * file directly (see cursor.test.mjs).
 */

/** Default rows per page for every paginated list. */
export const PAGE_SIZE = 10;

export interface Cursor {
  dir: 'after' | 'before';
  value: string;
  id: string;
}

export interface KeysetPage<T> {
  items: T[];
  next: string | null;
  prev: string | null;
}

/** For a list whose parent id is malformed: nothing to page. */
export const EMPTY_PAGE: KeysetPage<never> = {
  items: [],
  next: null,
  prev: null,
};

const OBJECT_ID = /^[a-f\d]{24}$/i;
const state = globalThis as typeof globalThis & { nexusCursorKey?: Buffer };
const key = (state.nexusCursorKey ??= randomBytes(32));

const sign = (scope: string, payload: string) =>
  createHmac('sha256', key).update(`${scope}\n${payload}`).digest();

export function encodeCursor(scope: string, cursor: Cursor): string {
  const payload = Buffer.from(
    JSON.stringify([cursor.dir, cursor.value, cursor.id]),
  ).toString('base64url');
  return `${payload}.${sign(scope, payload).toString('base64url')}`;
}

export function decodeCursor(
  scope: string,
  token: string | null | undefined,
): Cursor | null {
  const [payload, tag, extra] = token?.split('.') ?? [];
  if (!payload || !tag || extra !== undefined) return null;
  const expected = sign(scope, payload);
  const given = Buffer.from(tag, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;
  try {
    const [dir, value, id] = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    );
    const valid =
      (dir === 'after' || dir === 'before') &&
      typeof value === 'string' &&
      typeof id === 'string' &&
      OBJECT_ID.test(id);
    return valid ? { dir, value, id } : null;
  } catch {
    return null;
  }
}

/** Filter and sort for one keyset step. `field` is the sort field; ties break on `_id`. */
export function keysetQuery(field: string, cursor: Cursor | null) {
  const back = cursor?.dir === 'before';
  const order = back ? -1 : 1;
  const sort: Record<string, 1 | -1> =
    field === '_id' ? { _id: order } : { [field]: order, _id: order };
  if (!cursor) return { match: {}, sort };
  const op = back ? '$lt' : '$gt';
  const match =
    field === '_id'
      ? { _id: { [op]: cursor.id } }
      : {
          $or: [
            { [field]: { [op]: cursor.value } },
            { [field]: cursor.value, _id: { [op]: cursor.id } },
          ],
        };
  return { match, sort };
}

/** Turns `limit + 1` fetched rows into a page with next/prev tokens. */
export function pageResult<T extends { _id: { toString(): string } }>(
  rows: T[],
  cursor: Cursor | null,
  limit: number,
  field: string,
  scope: string,
): KeysetPage<T> {
  const back = cursor?.dir === 'before';
  const more = rows.length > limit;
  const items = rows.slice(0, limit);
  if (back) items.reverse();
  const at = (dir: Cursor['dir'], row: T | undefined) => {
    if (!row) return null;
    const id = row._id.toString();
    const value =
      field === '_id' ? id : String((row as Record<string, unknown>)[field]);
    return encodeCursor(scope, { dir, value, id });
  };
  return {
    items,
    next: back || more ? at('after', items.at(-1)) : null,
    prev: (back ? more : cursor) ? at('before', items[0]) : null,
  };
}

/** One keyset page of `model` rows matching `filter`, sorted by `field` then `_id`. */
export async function keysetPage<T extends { _id: Types.ObjectId }>(
  model: Model<T>,
  filter: Record<string, unknown>,
  opts: { field: string; scope: string; cursor?: string | null; limit: number },
): Promise<KeysetPage<T>> {
  const cursor = decodeCursor(opts.scope, opts.cursor);
  const { match, sort } = keysetQuery(opts.field, cursor);
  const rows = (await model
    .find(cursor ? { $and: [filter, match] } : filter)
    .sort(sort)
    .limit(opts.limit + 1)
    .lean()
    .exec()) as T[];
  return pageResult(rows, cursor, opts.limit, opts.field, opts.scope);
}
