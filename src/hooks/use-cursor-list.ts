'use client';

import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { mergePages, type ForwardPage } from '@/lib/pagination/page';

/**
 * Client side of a cursor-paginated list: Load more or scroll-to-load over
 * `useInfiniteQuery`. `fetchPage(cursor)` returns `{ items, next }` (a
 * `Page<T>` from the server works as-is).
 *
 * Pass `initialPage` when the first page was rendered on the server. It is
 * shown straight from props and never cached, so a server refresh (new
 * `initialPage`) always wins; only the pages after it are cached, under a key
 * that includes `initialPage.next`, so a new first page starts a fresh tail.
 * The tail is fetched on `loadMore()`, not on mount.
 */
export function useCursorList<T>({
  queryKey,
  fetchPage,
  getKey,
  initialPage,
  enabled = true,
  rootSelector = '[data-slot="scroll-area-viewport"]',
}: {
  queryKey: readonly unknown[];
  fetchPage: (cursor: string | null) => Promise<ForwardPage<T>>;
  getKey: (item: T) => string;
  initialPage?: ForwardPage<T>;
  enabled?: boolean;
  /** Scroll container the sentinel observes within; falls back to the viewport. */
  rootSelector?: string;
}) {
  const feed = useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: initialPage ? [...queryKey, initialPage.next] : queryKey,
      queryFn: ({ pageParam }) => fetchPage(pageParam),
      initialPageParam: initialPage?.next ?? null,
      getNextPageParam: (last: ForwardPage<T>) => last.next,
      enabled: enabled && !initialPage,
    }),
  );

  // With a server page and nothing fetched yet, the next cursor is the server
  // page's; once the tail has loaded, react-query knows.
  const hasMore = feed.data
    ? feed.hasNextPage
    : initialPage
      ? initialPage.next !== null
      : false;
  const { isFetchingNextPage, isFetchNextPageError, fetchNextPage } = feed;
  const loadMore = useCallback(() => {
    if (hasMore && !isFetchingNextPage) void fetchNextPage();
  }, [hasMore, isFetchingNextPage, fetchNextPage]);

  // Optional infinite scroll: render <div ref={sentinelRef} /> after the last
  // row. Re-subscribes after each load, so a still-visible sentinel keeps
  // loading until the viewport is full. It does not auto-retry after a failed
  // fetch (that would loop while the sentinel stays visible); the caller's
  // retry button calls `loadMore()`.
  const [sentinel, setSentinel] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!sentinel || !hasMore || isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMore();
      },
      { root: sentinel.closest(rootSelector), rootMargin: '160px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, hasMore, isFetchNextPageError, loadMore, rootSelector]);

  return {
    items: mergePages(
      [...(initialPage ? [initialPage] : []), ...(feed.data?.pages ?? [])],
      getKey,
    ),
    hasMore,
    loadMore,
    pending: isFetchingNextPage,
    error: feed.isError,
    initialLoad: feed.isLoading,
    sentinelRef: setSentinel,
  };
}
