'use client';

/**
 * useActionsFeed — the fetch/pagination engine behind ActionsDataTable:
 * the shared `useCursorList` over getActionsListPage, refetching from
 * scratch whenever filters/range change, with scroll-to-load on the
 * sentinel ActionsDataTable renders after its last row.
 *
 * useActionsPages — the same pages one at a time, for Previous/Next.
 */

import { useState } from 'react';
import {
  keepPreviousData,
  queryOptions,
  useQuery,
} from '@tanstack/react-query';
import {
  getActionsListPage,
  type ActionsListScope,
} from '@/actions/actions-feed';
import { useCursorList } from '@/hooks/use-cursor-list';
import { PAGE_SIZE } from '@/lib/pagination/page';
import type { Action, ActionQuery, ActionsPage } from './types';

/**
 * Kind filter values as understood by the QUERY layer. 'ALL' means no
 * kind filter at all. 'OTHER' IS sent upstream — the real query
 * (actionMatchFilter in domain/actions/queries.ts) understands it as
 * `kind NOT IN (CHECK_IN, CHECK_OUT)`. This hook also applies the
 * exclusion itself below, as a cheap client-side safety net.
 */
function isOtherKind(kind: string): boolean {
  return kind !== 'CHECK_IN' && kind !== 'CHECK_OUT';
}

function applyClientSideKindFilter(items: Action[], kind: ActionQuery['kind']) {
  if (kind === 'OTHER') return items.filter((item) => isOtherKind(item.kind));
  return items;
}

/**
 * Fetches one page and, if the client-side 'OTHER' filter would leave it
 * empty while more pages exist, keeps fetching forward until it finds a
 * page with at least one matching row (or runs out of pages).
 */
async function fetchUntilNonEmptyOrExhausted(
  scope: ActionsListScope,
  query: ActionQuery,
  startCursor: string | null,
): Promise<ActionsPage> {
  let cursorToFetch = startCursor;
  const collected: Action[] = [];

  // Bounded loop so a pathological "OTHER" filter that matches almost
  // nothing can't hang the UI in a silent fetch storm.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const page = await getActionsListPage(scope, {
      ...query,
      cursor: cursorToFetch,
    });
    const filtered = applyClientSideKindFilter(page.items, query.kind);
    collected.push(...filtered);
    cursorToFetch = page.next;

    const gotSomething = collected.length > 0;
    const noMorePages = !cursorToFetch;
    if (gotSomething || noMorePages) {
      return { items: collected, next: cursorToFetch };
    }
  }
  return { items: collected, next: cursorToFetch };
}

export function useActionsFeed(scope: ActionsListScope, query: ActionQuery) {
  const feed = useCursorList({
    queryKey: ['actions', scope, query],
    fetchPage: (cursor) => fetchUntilNonEmptyOrExhausted(scope, query, cursor),
    getKey: (action) => action.id,
  });
  return { ...feed, retry: feed.loadMore };
}

/**
 * One page of actions at a time. The list is forward-only, so the cursors
 * of the pages visited so far are kept as a trail: Next pushes the current
 * page's `next`, Previous pops. A filter/range change starts a new trail
 * at page 1. Pages are PAGE_SIZE rows, like the other paginated tables.
 */
export function useActionsPages(
  scope: ActionsListScope,
  listQuery: ActionQuery,
) {
  const query = { ...listQuery, limit: PAGE_SIZE };
  const key = JSON.stringify([scope, query]);
  const [trail, setTrail] = useState<{
    key: string;
    cursors: (string | null)[];
  }>({ key, cursors: [null] });
  const cursors = trail.key === key ? trail.cursors : [null];
  const cursor = cursors.at(-1) ?? null;

  const page = useQuery(
    queryOptions({
      queryKey: ['actions-page', scope, query, cursor],
      queryFn: () => fetchUntilNonEmptyOrExhausted(scope, query, cursor),
      placeholderData: keepPreviousData,
    }),
  );
  // While the previous page is still shown as a placeholder its `next`
  // belongs to that page, not this one.
  const next = page.isPlaceholderData ? null : (page.data?.next ?? null);

  return {
    items: page.data?.items ?? [],
    hasNext: next !== null,
    hasPrev: cursors.length > 1,
    goNext: () => {
      if (next) setTrail({ key, cursors: [...cursors, next] });
    },
    goPrev: () => setTrail({ key, cursors: cursors.slice(0, -1) }),
    loading: page.isFetching,
    error: page.isError,
    retry: () => void page.refetch(),
  };
}
