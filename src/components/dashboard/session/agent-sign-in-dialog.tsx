'use client';

import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/composite/copy-button';
import { useAgentSession } from './agent-session-provider';

/**
 * AWS IAM Identity Center device-authorization dialog. Opened via context,
 * not a trigger. The provider auto-opens the AWS approval tab and polls
 * the server for the outcome.
 */
export function AgentSignInDialog() {
  const {
    dialogOpen,
    closeSignInDialog,
    deviceAuth,
    derivedAgentStatus,
    agentLabel,
    error,
  } = useAgentSession();

  const authorizing = derivedAgentStatus === 'authorizing';
  const signedIn = derivedAgentStatus === 'signed-in';
  const failed = derivedAgentStatus === 'error';

  return (
    <Dialog
      open={dialogOpen}
      onOpenChange={(open) => {
        if (!open) closeSignInDialog();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Sign in as support agent</DialogTitle>
        </DialogHeader>

        <div className="flex min-w-0 flex-col items-center gap-2 rounded-xl border bg-muted/30 py-5">
          <span className="text-xs font-medium text-muted-foreground">
            Verification code
          </span>
          <span className="font-mono text-2xl font-semibold tracking-[0.3em]">
            {deviceAuth?.userCode ?? '······'}
          </span>
        </div>

        <Button
          size="sm"
          className="w-full gap-2"
          disabled={!deviceAuth}
          onClick={() =>
            deviceAuth &&
            window.open(
              deviceAuth.verificationUriComplete,
              '_blank',
              'noopener',
            )
          }
        >
          <ExternalLink className="size-4" />
          Open AWS sign-in
        </Button>

        <div className="flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
            {deviceAuth?.verificationUri ?? ''}
          </span>
          <CopyButton
            value={deviceAuth?.verificationUri ?? ''}
            aria-label="Copy verification URL"
          />
        </div>

        {authorizing && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Waiting for approval
          </p>
        )}
        {signedIn && (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-600">
            <CheckCircle2 className="size-4" />
            Signed in as {agentLabel}
          </p>
        )}
        {failed && (
          <p className="text-sm font-medium text-amber-600">
            {error ?? 'Sign-in failed'}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
