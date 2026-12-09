'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  Download,
  Loader2,
  LogIn,
  PlugZap,
  RefreshCwIcon,
  Settings2,
  Unplug,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { CopyButton } from '@/components/composite/copy-button';
import { useAgentSession } from '@/components/dashboard/session/agent-session-provider';
import { ownerName } from '@/components/dashboard/tunnel/tunnel-control';
import { AutoUpdateSetupDialog } from '@/components/dashboard/tunnel/auto-update-dialog';
import { downloadProxifierProfile } from '@/lib/proxifier-profile';
import {
  closeTunnel,
  getTunnelStatus,
  launchProxifierProfile,
  openTunnelAndWait,
  type TunnelActionError,
} from '@/actions/tunnel-control';

type Busy = 'opening' | 'closing' | 'refreshing' | null;
type Notice = { tone: 'warn' | 'error'; message: string } | null;

function ownerNotice(owner: string | null | undefined): Notice {
  return {
    tone: 'warn',
    message: `Opened by ${ownerName(owner)}. Only they can close it.`,
  };
}

function noticeFor(error: TunnelActionError): Notice {
  if (error.code === 'device_busy' && error.owner)
    return ownerNotice(error.owner);
  return {
    tone: error.code === 'still_starting' ? 'warn' : 'error',
    message: error.message,
  };
}

export function TunnelActions({
  deviceId,
  gateName,
  deviceIps,
  initialUrl,
}: {
  deviceId: string;
  gateName: string;
  deviceIps: string[];
  initialUrl: string | null;
}) {
  const { isSignedIn, requestSignIn } = useAgentSession();
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [stillClosing, setStillClosing] = useState(false);
  const [proxifier, setProxifier] = useState<'launched' | 'manual' | null>(
    null,
  );
  const [launching, setLaunching] = useState(false);

  async function handleProxifier() {
    setLaunching(true);
    const result = await launchProxifierProfile(deviceId).catch(() => null);
    setLaunching(false);
    if (result?.ok) {
      setProxifier('launched');
      return;
    }
    // Not supported here / Proxifier missing: today's download + import flow.
    if (url) downloadProxifierProfile(url, gateName, deviceId, deviceIps);
    setProxifier('manual');
  }

  async function handleOpen() {
    if (!isSignedIn) {
      try {
        await requestSignIn();
      } catch {
        return; // cancelled or failed — the sign-in dialog already explains why
      }
    }
    setBusy('opening');
    setNotice(null);
    try {
      const result = await openTunnelAndWait(deviceId);
      if (result.ok) setUrl(result.data.url);
      else if (result.code === 'still_closing') setStillClosing(true);
      else setNotice(noticeFor(result));
    } finally {
      setBusy(null);
    }
  }

  async function handleClose() {
    setBusy('closing');
    setCloseError(null);
    try {
      const result = await closeTunnel(deviceId);
      if (result.ok || result.code === 'no_lease') {
        setUrl(null);
        setConfirmClose(false);
      } else {
        setCloseError(result.message);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleRefresh() {
    setBusy('refreshing');
    setNotice(null);
    try {
      const result = await getTunnelStatus(deviceId);
      if (!result.ok) {
        setNotice(noticeFor(result));
        return;
      }
      const lease = result.data;
      const mine = lease.status === 'up' && lease.isOwner;
      setUrl(mine ? lease.url : null);
      if (lease.status === 'up' && !lease.isOwner) {
        setNotice(ownerNotice(lease.owner));
      } else if (lease.status === 'starting') {
        setNotice({ tone: 'warn', message: 'The tunnel is still starting.' });
      } else if (lease.status === 'closing') {
        setNotice({ tone: 'warn', message: 'The tunnel is still closing.' });
      }
    } finally {
      setBusy(null);
    }
  }

  let primary: React.ReactNode;
  if (!isSignedIn) {
    primary = (
      <Button size="sm" className="gap-2" onClick={handleOpen}>
        <LogIn className="size-4" />
        Sign in to control
      </Button>
    );
  } else if (url) {
    primary = (
      <Button
        size="sm"
        variant="outline"
        className="gap-2"
        disabled={busy !== null}
        onClick={() => setConfirmClose(true)}
      >
        <Unplug className="size-4" />
        Close tunnel
      </Button>
    );
  } else {
    primary = (
      <Button
        size="sm"
        className="gap-2"
        disabled={busy !== null}
        onClick={handleOpen}
      >
        {busy === 'opening' ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <PlugZap className="size-4" />
        )}
        {busy === 'opening' ? 'Opening…' : 'Open tunnel'}
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:items-end">
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {primary}
        {url && (
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            disabled={launching}
            onClick={handleProxifier}
          >
            <Image
              src="/third-party/proxifier-logo.png"
              height={20}
              width={20}
              alt=""
            />
            Connect with Proxifier
          </Button>
        )}
        {isSignedIn && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={handleRefresh}
                aria-label="Refresh tunnel status"
              >
                <RefreshCwIcon
                  className={busy === 'refreshing' ? 'animate-spin' : undefined}
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Refresh tunnel status</p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {url && (
        <div className="flex max-w-full items-center gap-1 rounded-xl border bg-muted/70 px-2 py-1 text-sm">
          <code className="min-w-0 truncate text-xs">{url}</code>
          <CopyButton value={url} aria-label="Copy tunnel endpoint" />
        </div>
      )}
      {notice && (
        <p
          role="status"
          className={`text-xs ${
            notice.tone === 'error'
              ? 'text-status-error'
              : 'text-muted-foreground'
          }`}
        >
          {notice.message}
        </p>
      )}

      <Dialog open={confirmClose} onOpenChange={setConfirmClose}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Close this tunnel?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Anyone connected through it will be disconnected.
          </p>
          {closeError && (
            <p className="text-sm text-status-error">{closeError}</p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmClose(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy === 'closing'}
              onClick={handleClose}
            >
              {busy === 'closing' && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Close tunnel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={stillClosing} onOpenChange={setStillClosing}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Tunnel still closing</DialogTitle>
            <DialogDescription>
              The previous tunnel for this gate hasn&apos;t finished closing
              yet. Wait a moment, then try opening it again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button size="sm" onClick={() => setStillClosing(false)}>
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={proxifier !== null}
        onOpenChange={(open) => !open && setProxifier(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Connect with Proxifier</DialogTitle>
            <DialogDescription>
              {proxifier === 'launched'
                ? "Proxifier is loading the gate's profile. Confirm any prompts it shows (Yes, then Save) and traffic from this computer will route through the gate's tunnel."
                : "Proxifier could not be launched automatically, so a profile has been downloaded. Once imported, it routes traffic from this computer through the gate's tunnel."}
            </DialogDescription>
          </DialogHeader>
          {proxifier === 'manual' && (
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              <li>Open Proxifier.</li>
              <li>
                Go to <span className="font-medium text-foreground">File</span>,
                then <span className="font-medium text-foreground">Import</span>
                .
              </li>
              <li>Select the profile file that was downloaded.</li>
            </ol>
          )}
          <DialogFooter className="sm:justify-between">
            <AutoUpdateSetupDialog>
              <Button variant="ghost" size="sm" className="gap-2">
                <Settings2 className="size-4" />
                Set up auto-update
              </Button>
            </AutoUpdateSetupDialog>
            <div className="flex gap-2">
              {url && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() =>
                    downloadProxifierProfile(url, gateName, deviceId, deviceIps)
                  }
                >
                  <Download className="size-4" />
                  Download profile again
                </Button>
              )}
              <Button size="sm" onClick={() => setProxifier(null)}>
                Done
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
