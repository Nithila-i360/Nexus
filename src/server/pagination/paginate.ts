import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { Model, Types } from 'mongoose';
import type { Page } from '@/lib/pagination/page';

/**
 * Signed keyset pagination, shared by every cursor-paginated list.
 *
 * - Keyset, never `skip`: a page is "rows past (value, _id)" on one sort
 *   field, so any depth costs the same given an index on
 *   `{ ...filterFields, sortField, _id }`.
 * - Caller contract: the sort field is a string, finite number or valid Date
 *   on EVERY row, all of one type. Mongo's `$gt`/`$lt` never match null,
 *   missing or other-typed values, so rows that break this can be silently
 *   skipped when paging (desc or backward) — only a boundary row is caught
 *   (it throws). Check the data before paginating a field. Top-level fields
 *   only (no `a.b`).
 * - The token is `base64url([back, type, value, id]).base64url(hmac)`. The
 *   HMAC covers a scope derived from the list `name`, the sort and a hash of
 *   the filter, so a cursor can't be replayed on another list/sort/filter
 *   and a caller can't forget a filter. A bad, foreign or tampered token
 *   means page 1; user input never reaches a query operator. Build filters in
 *   a fixed key order (the hash is order-sensitive; a reordered filter just
 *   resets to page 1). ObjectIds, Dates and RegExps are handled.
 * - Per-process key (on globalThis for dev HMR): a restart sends open
 *   cursors back to page 1.
 *
 * Runtime imports are node:crypto only, so `node --test` loads this directly.
 */

export type SortValue = string | number | Date;
export interface Sort {
  field: string;
  dir: 1 | -1;
}
export interface PaginateOptions {
  /** Identifies the list; part of the cursor scope. */
  name: string;
  filter: Record<string, unknown>;
  sort: Sort;
  cursor?: string | null;
  limit: number;
}

interface Cursor {
  back: boolean;
  value: SortValue;
  id: string;
}

const OBJECT_ID = /^[a-f\d]{24}$/i;
const state = globalThis as typeof globalThis & { nexusPaginationKey?: Buffer };
const key = (state.nexusPaginationKey ??= randomBytes(32));

function scopeOf({ name, filter, sort }: PaginateOptions): string {
  const digest = createHash('sha256')
    .update(
      JSON.stringify(filter, (_key, value) =>
        value instanceof RegExp ? value.toString() : value,
      ),
    )
    .digest('base64url');
  return `${name}|${sort.field}|${sort.dir}|${digest}`;
}

const sign = (scope: string, payload: string) =>
  createHmac('sha256', key).update(`${scope}\n${payload}`).digest();

function encode(scope: string, { back, value, id }: Cursor): string {
  const typed =
    value instanceof Date
      ? ['d', value.toISOString()]
      : typeof value === 'number'
        ? ['n', value]
        : ['s', value];
  const payload = Buffer.from(
    JSON.stringify([back ? 1 : 0, ...typed, id]),
  ).toString('base64url');
  return `${payload}.${sign(scope, payload).toString('base64url')}`;
}

function decode(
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
    const [back, type, raw, id] = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    );
    if (
      (back !== 0 && back !== 1) ||
      typeof id !== 'string' ||
      !OBJECT_ID.test(id)
    )
      return null;
    if (type === 's' && typeof raw === 'string')
      return { back: back === 1, value: raw, id };
    if (type === 'n' && Number.isFinite(raw))
      return { back: back === 1, value: raw, id };
    if (type === 'd' && typeof raw === 'string') {
      const value = new Date(raw);
      return Number.isNaN(value.getTime())
        ? null
        : { back: back === 1, value, id };
    }
    return null;
  } catch {
    return null;
  }
}

/** Filter and sort for one keyset step. Ties break on `_id`, same direction. */
function keyset({ field, dir }: Sort, cursor: Cursor | null) {
  const order = (cursor?.back ? -dir : dir) as 1 | -1;
  const sort: Record<string, 1 | -1> =
    field === '_id' ? { _id: order } : { [field]: order, _id: order };
  if (!cursor) return { match: null, sort };
  const op = order === 1 ? '$gt' : '$lt';
  const match: Record<string, unknown> =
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

function anchor(row: { _id: { toString(): string } }, field: string) {
  const id = row._id.toString();
  const value = field === '_id' ? id : (row as Record<string, unknown>)[field];
  const valid =
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (value instanceof Date && !Number.isNaN(value.getTime()));
  if (!valid)
    throw new Error(
      `paginate: sort field "${field}" is not a string, finite number or valid Date on row ${id}`,
    );
  return { value: value as SortValue, id };
}

/** One keyset page of `model` rows matching `filter`. */
export async function paginate<T extends { _id: Types.ObjectId }>(
  model: Model<T>,
  opts: PaginateOptions,
): Promise<Page<T>> {
  const { filter, sort, limit } = opts;
  const scope = scopeOf(opts);
  const cursor = decode(scope, opts.cursor);
  const { match, sort: order } = keyset(sort, cursor);
  const rows = (await model
    .find(match ? { $and: [filter, match] } : filter)
    .sort(order)
    .limit(limit + 1)
    .lean()
    .exec()) as T[];

  // Stale cursor (rows deleted past/before it): nothing left in that
  // direction, so start over from page 1.
  if (cursor && rows.length === 0)
    return paginate(model, { ...opts, cursor: null });

  const back = cursor?.back === true;
  const more = rows.length > limit;
  const items = rows.slice(0, limit);
  if (back) items.reverse();
  const at = (backward: boolean, row: T | undefined) =>
    row ? encode(scope, { back: backward, ...anchor(row, sort.field) }) : null;
  // Paging back always has a next page (the one we left); paging forward has
  // a prev page whenever we arrived by cursor.
  return {
    items,
    next: back || more ? at(false, items.at(-1)) : null,
    prev: (back ? more : cursor !== null) ? at(true, items[0]) : null,
  };
}
