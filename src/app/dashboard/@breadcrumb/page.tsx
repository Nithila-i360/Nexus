import { DashboardBreadcrumb } from '@/components/dashboard/breadcrumb';

/** `/dashboard` itself. Must exist (not just default.tsx) so a soft navigation back to the overview replaces the previous crumbs. */
export default function OverviewBreadcrumb() {
  return <DashboardBreadcrumb />;
}
