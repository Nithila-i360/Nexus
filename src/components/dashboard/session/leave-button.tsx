'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { leave } from '@/actions/leave';
import { useOpenTunnels } from './use-open-tunnels';

export function LeaveButton() {
  const { data: tunnels } = useOpenTunnels();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  function handleClick() {
    if (tunnels?.length) {
      setConfirmOpen(true);
      return;
    }
    void doLeave();
  }

  async function doLeave() {
    setLeaving(true);
    await leave();
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={handleClick}
        disabled={leaving}
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Leave</span>
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              Leaving will close {tunnels?.length}{' '}
              {tunnels?.length === 1 ? 'tunnel' : 'tunnels'}
            </DialogTitle>
          </DialogHeader>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {tunnels?.map((tunnel) => (
              <li key={tunnel.deviceId}>{tunnel.label}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={leaving}
              onClick={() => void doLeave()}
            >
              Leave anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
