'use client';

import Link from 'next/link';
import { PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useOpenTunnels } from './use-open-tunnels';

/** Every controller this agent currently has a tunnel open to */
export function OpenTunnelsMenu() {
  const { data: tunnels } = useOpenTunnels();
  if (!tunnels?.length) return null;

  return (
    <div className="flex items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1.5">
            <PlugZap className="size-4" />
            {tunnels.length} open
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Open tunnels</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {tunnels.map((tunnel) => (
            <DropdownMenuItem key={tunnel.deviceId} asChild>
              <Link href={tunnel.href}>{tunnel.label}</Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
