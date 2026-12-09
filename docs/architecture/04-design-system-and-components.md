# Design System and Components

## Runtime Tokens

The runtime source of truth is [src/app/globals.css](../../src/app/globals.css), with font variables loaded by [src/app/layout.tsx](../../src/app/layout.tsx).

- **Fonts**: Roboto for `--font-sans`; IBM Plex Sans for `--font-heading`.
- **Core light colors**: white background/card (`oklch(1 0 0)`), dark foreground (`oklch(0.148 0.004 228.8)`), blue-cyan primary (`oklch(0.52 0.105 223.128)`), cool neutral secondary/muted/accent, destructive red (`oklch(0.577 0.245 27.325)`), cool gray border/input/ring.
- **Status colors**: `--status-success` (green), `--status-error` (aliases `--destructive`), `--status-warning` (amber) — both light and dark values defined.
- **Dark theme**: a `.dark` token set exists.
- **Radius**: base `--radius: 0.296rem`. Derived tokens follow the same `sm/md/lg/xl/2xl/3xl/4xl` multiplier scale as the primitives use.
- **Sidebar tokens**: a dedicated `--sidebar*` token set (background, foreground, primary, accent, border, ring), separate from the general theme tokens, used by [ui/sidebar.tsx](../../src/components/ui/sidebar.tsx).
- **Spacing/type scale**: no custom spacing or font-size scale; components use Tailwind utilities directly (`gap-4`, `p-5`, `text-sm`, `text-2xl`, etc.).

## Component Inventory

### Primitives — `src/components/ui`

`accordion`, `alert`, `avatar`, `badge`, `button`, `card`, `dialog`, `field`, `input`, `input-group`, `label`, `popover`, `progress`, `scroll-area`, `select`, `separator`, `sheet`, `sidebar`, `skeleton`, `table`, `textarea`, `toggle`, `toggle-group`, `tooltip`. (`chart.tsx` from the old component set was deliberately not carried forward — it had no importers anywhere in the app.)

### Layout and shell — `src/components/dashboard`

- `dashboard-header.tsx`: header, search, sidebar toggle, disconnect action.
- `dashboard-sidebar.tsx`: sidebar shell — top-level nav (Overview, Organisations, Active Sites Report) plus the resource hierarchy tree.
- `hierarchy.tsx`: the resource hierarchy tree itself (rewritten from scratch this port — see [07](./07-handover-and-next-steps.md)).
- `breadcrumb.tsx`, `dashboard-page-title.tsx`: page-header primitives shared by every dashboard route.
- `details.tsx`: `DetailCard`, `MetadataCard`, `StatCards` — generic detail-page building blocks.

### Browse / list infrastructure

- `browse-lists.tsx`: organisation, site, group, and gate list tables with load-more.
- `load-more-button.tsx`, `use-load-more.ts`: the shared cursor-pagination pattern (`@tanstack/react-query` `useInfiniteQuery` under the hood).

### Worker feature

- `org-worker-table.tsx`, `site-worker-list.tsx`, `worker-assignments-table.tsx`, `worker-summary-card.tsx`.

### Actions feature — `src/components/dashboard/actions`

- `primitives/`: `action-kind-badge`, `actions-data-table`, `actions-range-select`, `device-kpi-card-row`, `kpi-card-row`, `table-filter-bar`, `use-actions-feed`, plus a local `types.ts`.
- `composites/`: `actions-kpi-section`, `actions-range-provider`, `actions-table-section`, `device-actions-kpi-section`.
- `org-summary/`: `composites/org-actions-summary-section` and `primitives/` (`hybrid-bar-list`, `hybrid-bar-list-row`, `display-limit-select`, `types`).
- `worker-profile/composites/worker-actions-section`.

### Live device status — `src/components/dashboard/live-status`

`capacity-ring`, `connectivity-icon`, `device-live-status-card`, `device-online-indicator`, `device-stub-card`, `device-sync-status`, `use-gate-live-status`.

### Support-agent session — `src/components/dashboard/session`

`agent-chip`, `agent-session-provider`, `agent-sign-in-dialog`.

### Feature-flag display

`feature-grid.tsx` (uses `Dialog`).

### Page-local components

- `src/app/dashboard/gates/[gateId]/_components/gate-connectivity-section.tsx`
- `src/app/dashboard/devices/[deviceId]/_components/{device-connectivity-status,tunnel-control,use-tunnel-lease}`
- `src/app/dashboard/reports/active-sites/active-sites-report-client.tsx`

### Composite / connection / providers

- `src/components/composite/`: `NexusLogo.tsx`, `copy-button.tsx`.
- `src/components/connection/connect-form.tsx`: MongoDB URI form.
- `src/components/providers/query-provider.tsx`: the app-wide `@tanstack/react-query` client provider, mounted in [app/layout.tsx](../../src/app/layout.tsx).

### Route-level state

- `src/app/dashboard/{loading,error,not-found}.tsx`.
- `src/app/dashboard/layout.tsx`: connection guard, hierarchy root data fetch, `SidebarProvider`/`AgentSessionProvider` composition.
