import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import DashboardSidebar from '@/components/dashboard/dashboard-sidebar';
import { SidebarProvider } from '@/components/ui/sidebar';
import { requireActiveDatabaseConnection } from '@/server/session';
import { listTreeNodes } from '@/domain/hierarchy';
import { AgentSessionProvider } from '@/components/dashboard/session/agent-session-provider';

// Everything under /dashboard reads the live DB connection the agent opens at
// runtime, so none of it can be prerendered at build time.
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
  breadcrumb,
}: LayoutProps<'/dashboard'>) {
  requireActiveDatabaseConnection();
  const initialOrganisations = await listTreeNodes('organisation', null, '');

  return (
    <AgentSessionProvider>
      <SidebarProvider>
        <DashboardSidebar initialOrganisations={initialOrganisations} />
        <div className="flex flex-col min-h-0 w-full">
          <DashboardHeader />
          <main className="flex flex-col gap-4 flex-1 p-8">
            {breadcrumb}
            {children}
          </main>
        </div>
      </SidebarProvider>
    </AgentSessionProvider>
  );
}
