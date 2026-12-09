/** Rows per page for every paginated list. */
export const PAGE_SIZE = 10;

/** One page of a cursor-paginated list. `next`/`prev` are opaque tokens;
 *  forward-only consumers (Load more, infinite scroll) just ignore `prev`. */
export interface Page<T> {
  items: T[];
  next: string | null;
  prev: string | null;
}

export type ForwardPage<T> = Pick<Page<T>, 'items' | 'next'>;

/** For a list whose parent id is malformed: nothing to page. */
export const EMPTY_PAGE: Page<never> = { items: [], next: null, prev: null };

/** Flattens fetched pages, de-duplicating by `key` (a row can shift between
 *  pages while the list changes). First position wins, latest value wins. */
export function mergePages<T>(
  pages: { items: T[] }[],
  key: (item: T) => string,
): T[] {
  const byKey = new Map<string, T>();
  for (const page of pages)
    for (const item of page.items) byKey.set(key(item), item);
  return [...byKey.values()];
}
