'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  ChevronRight,
  Columns3,
  Cpu,
  MapPin,
  Users,
} from 'lucide-react';
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from '@/components/ui/sidebar';
import { routes } from '@/lib/routes';
import {
  getHierarchyNodesPage,
  getHierarchyTrailPage,
} from '@/actions/hierarchy';
import type {
  CursorPage,
  HierarchyKind,
  HierarchyNode,
  HierarchyTrail,
} from '@/types/database';

const childKind: Partial<Record<HierarchyKind, HierarchyKind>> = {
  organisation: 'site',
  site: 'gate',
  gate: 'device',
};
const icons: Record<HierarchyKind, ComponentType<{ className?: string }>> = {
  organisation: Building2,
  site: MapPin,
  gate: Columns3,
  device: Cpu,
};

/** `ancestors` are the ids from the root down to this node's parent. */
function nodeHref(node: HierarchyNode, ancestors: string[]) {
  if (node.kind === 'organisation') return routes.org(node.id);
  if (node.kind === 'site') return routes.site(ancestors[0], node.id);
  if (node.kind === 'gate') {
    const [orgId, siteId] = ancestors;
    return routes.gate(orgId, siteId, node.id);
  }
  const [orgId, siteId, gateId] = ancestors;
  // An unpaired device hangs straight off its organisation in the tree.
  return siteId && gateId
    ? routes.device(orgId, siteId, gateId, node.id)
    : routes.orgDevice(orgId, node.id);
}

const OBJECT_ID = /^[a-f\d]{24}$/i;

/**
 * The active node, read straight from the nested dashboard URL:
 * /dashboard/[orgId](/[siteId](/[gateId](/[deviceId]))) or
 * /dashboard/[orgId]/devices/[deviceId]. Other routes (lists, workers,
 * reports) select nothing.
 */
function routeTarget(pathname: string) {
  const [root, orgId, ...rest] = pathname.split('/').filter(Boolean);
  if (root !== 'dashboard' || !orgId || !OBJECT_ID.test(orgId)) return null;
  if (rest[0] === 'devices')
    return rest.length === 2 && OBJECT_ID.test(rest[1])
      ? {
          kind: 'device' as const,
          id: rest[1],
          path: { orgId, deviceId: rest[1] },
        }
      : null;
  if (rest.length > 3 || !rest.every((segment) => OBJECT_ID.test(segment)))
    return null;
  const [siteId, gateId, deviceId] = rest;
  const kinds = ['organisation', 'site', 'gate', 'device'] as const;
  return {
    kind: kinds[rest.length],
    id: [orgId, ...rest].at(-1)!,
    path: { orgId, siteId, gateId, deviceId },
  };
}

/**
 * Which nodes a person has explicitly toggled by hand. Everything else
 * defaults to "expanded iff it's on the active trail" (see `isExpanded`).
 * A fresh navigation (pathname change) clears overrides only for the new
 * trail's own node ids, so the trail wins there without disturbing
 * anything else the person had open elsewhere in the tree.
 */
function useExpansion() {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  return {
    isExpanded: (id: string, onTrail: boolean) => overrides[id] ?? onTrail,
    toggle: (id: string, currentlyExpanded: boolean) =>
      setOverrides((current) => ({ ...current, [id]: !currentlyExpanded })),
    releaseTrail: (ids: string[]) =>
      setOverrides((current) => {
        const next = { ...current };
        for (const id of ids) delete next[id];
        return next;
      }),
  };
}

export default function SidebarResourceHierarchy({
  initialOrganisations,
}: {
  initialOrganisations: CursorPage<HierarchyNode>;
}) {
  const pathname = usePathname();
  const selected = useMemo(() => routeTarget(pathname), [pathname]);
  const expansion = useExpansion();
  // Scroll+highlight only ever fires once per pathname change (a fresh
  // navigation to a new active node), never in response to expand/
  // load-more clicks — see the effect below.
  const pendingScroll = useRef(false);
  const nodeRefs = useRef(new Map<string, HTMLElement>());

  const trailQuery = useQuery(
    queryOptions({
      queryKey: ['hierarchy', 'trail', selected],
      queryFn: () => (selected ? getHierarchyTrailPage(selected.path) : null),
      enabled: !!selected,
      // Switching between two siblings (e.g. two devices in the same gate)
      // gets a new query key. Without this, the tree briefly loses its
      // trail data mid-fetch and every shared ancestor collapses, then
      // reopens once the new trail lands — a visible flash.
      placeholderData: keepPreviousData,
    }),
  );
  const trail = trailQuery.data ?? null;
  const trailIds = useMemo(
    () =>
      Object.values(trail ?? {})
        .map((item) => item?.id)
        .filter((id): id is string => Boolean(id)),
    [trail],
  );

  useEffect(() => {
    pendingScroll.current = true;
    if (trailIds.length) expansion.releaseTrail(trailIds);
    // Trail hasn't necessarily loaded yet on the render right after a
    // pathname change; once it has (trailIds above), release runs again
    // for the real set. Only the pathname identifies "a fresh
    // navigation" — trailIds changing on its own must not re-trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!pendingScroll.current || !selected) return;
    const el = nodeRefs.current.get(selected.id);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    pendingScroll.current = false;
  });

  return (
    <Branch
      kind="organisation"
      page={initialOrganisations}
      trail={trail}
      activeId={selected?.id ?? null}
      expansion={expansion}
      nodeRefs={nodeRefs}
      ancestors={[]}
    />
  );
}

function Branch({
  kind,
  page,
  trail,
  activeId,
  expansion,
  nodeRefs,
  ancestors,
}: {
  kind: HierarchyKind;
  page: CursorPage<HierarchyNode>;
  trail: HierarchyTrail | null;
  activeId: string | null;
  expansion: ReturnType<typeof useExpansion>;
  nodeRefs: RefObject<Map<string, HTMLElement>>;
  ancestors: string[];
}) {
  const parentId = ancestors.at(-1) ?? null;
  const more = useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: ['hierarchy', 'children-more', kind, parentId],
      queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
        getHierarchyNodesPage(kind, parentId, pageParam),
      initialPageParam: page.nextCursor ?? undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      enabled: false,
    }),
  );
  const loaded = [
    ...page.items,
    ...(more.data?.pages.flatMap((p) => p.items) ?? []),
  ];
  const cursor =
    more.data?.pages.at(-1)?.nextCursor ?? (more.data ? null : page.nextCursor);

  // The active trail's node for this level — but ONLY if it actually
  // belongs to THIS branch's parent. `trail?.[kind]` is a single node
  // shared across the whole tree (e.g. one active "site"), so every
  // expanded organisation renders its own "site" Branch; without this
  // parentId check, the active site would get pinned into every other
  // organisation's site list too, not just the one it's actually in.
  //
  // Only pinned to the top when it's NOT already part of `loaded` — once
  // "Load more" has paged it in for real, it stays at its natural sorted
  // position instead of jumping around on every render.
  const trailNode =
    trail?.[kind]?.parentId === parentId ? trail[kind] : undefined;
  const items =
    trailNode && !loaded.some((item) => item.id === trailNode.id)
      ? [trailNode, ...loaded]
      : loaded;

  return (
    <>
      {items.map((item) => (
        <TreeNode
          key={item.id}
          item={item}
          trail={trail}
          activeId={activeId}
          expansion={expansion}
          nodeRefs={nodeRefs}
          ancestors={ancestors}
        />
      ))}
      {cursor && (
        <SidebarMenuItem>
          <Button
            variant="link"
            size="xs"
            disabled={more.isFetchingNextPage}
            onClick={() => {
              // Guard inside the handler too, not just via `disabled` — a
              // fast double-click can fire both handlers before React gets
              // a chance to re-render the disabled button, which would
              // otherwise request (and append) the same next page twice.
              if (!more.isFetchingNextPage) void more.fetchNextPage();
            }}
          >
            {more.isFetchingNextPage
              ? 'Loading…'
              : more.isError
                ? 'Retry loading'
                : 'Load more'}
          </Button>
        </SidebarMenuItem>
      )}
    </>
  );
}

function TreeNode({
  item,
  trail,
  activeId,
  expansion,
  nodeRefs,
  ancestors,
}: {
  item: HierarchyNode;
  trail: HierarchyTrail | null;
  activeId: string | null;
  expansion: ReturnType<typeof useExpansion>;
  nodeRefs: RefObject<Map<string, HTMLElement>>;
  ancestors: string[];
}) {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const nextKind = childKind[item.kind];
  const onTrail = trail?.[item.kind]?.id === item.id;
  const expanded = expansion.isExpanded(item.id, onTrail);
  const Icon = icons[item.kind];

  // Not part of the fetched hierarchy — a fixed link shown under every
  // organisation, at the same indentation as its sites.
  const workersHref =
    item.kind === 'organisation' ? routes.orgWorkers(item.id) : null;
  const workersActive =
    !!workersHref &&
    (pathname === workersHref || pathname.startsWith(`${workersHref}/`));

  const children = useQuery(
    queryOptions({
      queryKey: ['hierarchy', 'children', nextKind, item.id],
      queryFn: () =>
        nextKind ? getHierarchyNodesPage(nextKind, item.id) : null,
      enabled: expanded && !!nextKind,
    }),
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        size="sm"
        isActive={item.id === activeId}
        ref={(el) => {
          if (el) nodeRefs.current.set(item.id, el);
          else nodeRefs.current.delete(item.id);
        }}
        className="h-auto min-h-8 !overflow-visible py-2 pr-8 [&>span:last-child]:!overflow-visible [&>span:last-child]:!text-clip [&>span:last-child]:!whitespace-normal [&>span:last-child]:break-words"
      >
        <Link
          href={nodeHref(item, ancestors)}
          onClick={() => setOpenMobile(false)}
        >
          <Icon />
          {/* `[&>span:last-child]` above targets this span to let the
              label wrap instead of truncating — keep the label as this
              span's only child so it stays the last one. */}
          <span className="min-w-0">{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {nextKind && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="absolute right-1 top-1"
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label}`}
          aria-expanded={expanded}
          onClick={() => expansion.toggle(item.id, expanded)}
        >
          <ChevronRight
            className={`transition-transform ${expanded ? 'rotate-90' : ''}`}
          />
        </Button>
      )}
      {expanded && nextKind && (
        <SidebarMenuSub className="!mx-2 !px-1.5">
          {workersHref && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="sm" isActive={workersActive}>
                <Link href={workersHref} onClick={() => setOpenMobile(false)}>
                  <Users className="!size-3.5" />
                  <span>Workers</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {children.data ? (
            <Branch
              kind={nextKind}
              page={children.data}
              trail={trail}
              activeId={activeId}
              expansion={expansion}
              nodeRefs={nodeRefs}
              ancestors={[...ancestors, item.id]}
            />
          ) : children.isError ? (
            <SidebarMenuItem>
              <Button
                variant="link"
                size="xs"
                onClick={() => void children.refetch()}
              >
                Retry loading
              </Button>
            </SidebarMenuItem>
          ) : (
            <SidebarMenuItem className="px-3 py-1 text-xs text-muted-foreground">
              Loading…
            </SidebarMenuItem>
          )}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}
