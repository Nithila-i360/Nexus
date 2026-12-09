'use client';

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import { NexusLogo } from '../composite/NexusLogo';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import {
  Building2Icon,
  FileTextIcon,
  LayoutGridIcon,
  ShieldCheckIcon,
} from 'lucide-react';import { usePathname } from 'next/navigation';
import SidebarResourceHierarchy from './hierarchy';
import type { CursorPage, HierarchyNode } from '@/types/database';

export default function DashboardSidebar({
  initialOrganisations,
}: {
  initialOrganisations: CursorPage<HierarchyNode>;
}) {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarHeader className="h-14 py-2 px-4 border-b">
        <SidebarMenu>
          <SidebarMenuItem>
            <Link href={routes.overview()} aria-label="Nexus Dashboard Home">
              <NexusLogo size="sm" />
            </Link>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <NavigationItem
                href={routes.overview()}
                label="Overview"
                icon={<LayoutGridIcon />}
                active={pathname === routes.overview()}
              />
              <NavigationItem
                href={routes.organisations()}
                label="Organisations"
                icon={<Building2Icon />}
                active={pathname.startsWith(routes.organisations())}
              />
              <NavigationItem
                href={routes.groups()}
                label="Access Groups"
                icon={<ShieldCheckIcon />}
                active={pathname.startsWith(routes.groups())}
              />
              <NavigationItem
                href={routes.activeSitesReport()}
                label="Active Sites Report"
                icon={<FileTextIcon />}
                active={pathname.startsWith(routes.activeSitesReport())}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Resource Hierarchy</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarResourceHierarchy
                initialOrganisations={initialOrganisations}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}

function NavigationItem({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ReactElement;
  active: boolean;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild tooltip={label} isActive={active}>
        <Link href={href}>
          {icon}
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
