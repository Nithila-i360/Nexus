'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loader2, Lock, LogIn, PlugZap, RefreshCw, Unplug } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CopyButton } from '@/components/composite/copy-button';
import { useAgentSession } from '@/components/dashboard/session/agent-session-provider';
import { useTunnelLease } from './use-tunnel-lease';
import {
  ConnectivityIcon,
  type ConnectivityTone,
} from '@/components/dashboard/live-status/connectivity-icon';

/** Assumed-role ARN -> a readable label (its session name). */
export function ownerName(arn: string | null | undefined) {
  return arn?.split('/').pop() || 'another agent';
}

/** Shared with TunnelStatusIcon (and, via useDeviceConnectivityTone, the
 *  sidebar) so every consumer agrees on the controller's state from one
 *  poll. `enabled: false` short-circuits the query for a device that isn't
 *  a controller at all, without breaking the rules of hooks. */
export function useTunnelLinkState(deviceId: string, enabled = true) {
  const { statusQuery, openMutation, closeMutation } = useTunnelLease(
    deviceId,
    enabled,
  );
  const result = statusQuery.data;
  const lease = result?.ok ? result.data : null;
  const opening = openMutation.isPending || lease?.status === 'starting';
  const closing = closeMutation.isPending || lease?.status === 'closing';
  const isLive = lease?.status === 'up';
  const isError = Boolean((result && !result.ok) || lease?.status === 'failed');

  const linkState: ConnectivityTone = isLive
    ? 'live'
    : opening || closing || statusQuery.isLoading
      ? 'connecting'
      : isError
        ? 'error'
        : 'idle';

  return {
    statusQuery,
    openMutation,
    closeMutation,
    result,
    lease,
    opening,
    closing,
    isLive,
    isError,
    linkState,
  };
}

/** Drop-in for PageTitle's `iconSlot` — the title's icon box becomes a live
 *  read of the controller's tunnel state instead of a static device glyph. */
export function TunnelStatusIcon({ deviceId }: { deviceId: string }) {
  const { linkState } = useTunnelLinkState(deviceId);
  return <ConnectivityIcon tone={linkState} />;
}

export function TunnelControl({
  deviceId,
  gate,
}: {
  deviceId: string;
  /** Shown as a subtitle so the widget carries its own context when it's
   *  reached from the device page directly — omitted on the gate page,
   *  where that context is already the page itself. */
  gate?: { name: string; href: string } | null;
}) {
  const { isSignedIn, requestSignIn } = useAgentSession();
  const {
    statusQuery,
    openMutation,
    closeMutation,
    result,
    lease,
    opening,
    closing,
    isLive,
    isError,
  } = useTunnelLinkState(deviceId);
  const [confirmClose, setConfirmClose] = useState(false);

  async function handleOpen() {
    if (!isSignedIn) {
      try {
        await requestSignIn();
      } catch {
        return; // cancelled or failed — the sign-in dialog already explains why
      }
    }
    openMutation.mutate();
  }

  let message: React.ReactNode = null;
  let action: React.ReactNode;

  if (!isSignedIn) {
    message = 'Sign in as a support agent to open a tunnel to this controller.';
    action = (
      <Button className="gap-2" onClick={handleOpen}>
        <LogIn className="size-4" />
        Sign in to open
      </Button>
    );
  } else if (statusQuery.isLoading) {
    message = 'Checking tunnel state…';
  } else if (result && !result.ok) {
    message = result.message;
    action = (
      <Button
        variant="outline"
        className="gap-2"
        onClick={() => statusQuery.refetch()}
      >
        <RefreshCw className="size-4" />
        Retry
      </Button>
    );
  } else if (opening) {
    message = 'Opening tunnel. Can take up to a minute…';
  } else if (closing) {
    message = 'Closing tunnel…';
  } else if (isLive) {
    // No status message here — the URL below covers it. Ownership note
    // (if any) renders separately underneath it.
    if (lease?.isOwner) {
      action = (
        <Button
          variant="outline"
          className="gap-2"
          onClick={() => setConfirmClose(true)}
        >
          <Unplug className="size-4" />
          Close
        </Button>
      );
    }
  } else {
    message =
      lease?.status === 'failed'
        ? 'The last attempt failed. Try again.'
        : 'No active connection.';
    action = (
      <Button className="gap-2" onClick={handleOpen}>
        <PlugZap className="size-4" />
        Open tunnel
      </Button>
    );
  }

  const url = isLive ? (lease?.url ?? null) : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        {url ? (
          <div className="flex items-center gap-2 rounded-md bg-muted/50 py-1 pl-3 pr-1 text-xs text-muted-foreground">
            <code className="min-w-0 flex-1 truncate font-mono">{url}</code>
            <CopyButton value={url} aria-label="Copy tunnel endpoint" />
          </div>
        ) : (
          <p
            className={`text-sm ${
              isError && !opening && !closing
                ? 'text-status-error'
                : 'text-muted-foreground'
            }`}
          >
            {(opening || closing || statusQuery.isLoading) && (
              <Loader2 className="mr-1.5 inline size-3.5 animate-spin align-[-2px]" />
            )}
            {message}
            {gate && (
              <>
                {' '}
                <Link
                  href={gate.href}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  ({gate.name})
                </Link>
              </>
            )}
          </p>
        )}
        {isLive && !lease?.isOwner && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3" />
            Opened by {ownerName(lease?.owner)}. Only they can close it.
          </p>
        )}
      </div>

      {action}

      <Dialog open={confirmClose} onOpenChange={setConfirmClose}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Close this tunnel?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Anyone connected through it will be disconnected.
          </p>
          {closeMutation.isError && (
            <p className="text-sm text-status-error">
              {closeMutation.error.message}
            </p>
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
              onClick={() => {
                closeMutation.mutate(undefined, {
                  onSuccess: () => setConfirmClose(false),
                });
              }}
            >
              Close tunnel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
