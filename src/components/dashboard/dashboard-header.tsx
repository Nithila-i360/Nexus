import { SearchIcon } from 'lucide-react';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { AgentChip } from '@/components/dashboard/session/agent-chip';
import { OpenTunnelsMenu } from '@/components/dashboard/session/open-tunnels-menu';
import { LeaveButton } from '@/components/dashboard/session/leave-button';

export function DashboardHeader() {
  return (
    <header className="w-full h-14 flex justify-between items-center py-2 px-4 bg-card shadow-xs border-b">
      <SidebarTrigger />

      <div className="hidden md:flex w-[clamp(18rem,36vw,30rem)] gap-4 items-center">
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            placeholder="Search anything... (workers, devices, organizations)"
          />
        </InputGroup>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <AgentChip />
        <OpenTunnelsMenu />
        <LeaveButton />
      </div>
    </header>
  );
}
