'use client';

import { useState } from 'react';
import { ChevronDown, Loader2, LogIn, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from 'cn';
import { useAgentSession } from './agent-session-provider';

const IS_DEV = process.env.NODE_ENV !== 'production';

const menuItemClass =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted';

function hoursLeftLabel(minutesLeft: number) {
  return `${Math.max(1, Math.round(minutesLeft / 60))}h`;
}

/** Header session chip: low-emphasis identity of "who is acting" as a support agent. */
export function AgentChip() {
  const {
    derivedAgentStatus,
    agentLabel,
    minutesLeft,
    openSignInDialog,
    closeSignInDialog,
    signOut,
    reauthenticate,
    forceExpire,
  } = useAgentSession();
  const [menuOpen, setMenuOpen] = useState(false);

  if (derivedAgentStatus === 'signed-out') {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="gap-2"
        onClick={openSignInDialog}
      >
        <LogIn className="size-4" />
        Sign in
      </Button>
    );
  }

  if (derivedAgentStatus === 'expired') {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="gap-2"
        onClick={openSignInDialog}
      >
        Session expired
      </Button>
    );
  }

  if (derivedAgentStatus === 'error') {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 text-amber-600"
        onClick={openSignInDialog}
      >
        <RefreshCw className="size-4" />
        Sign-in failed · Retry
      </Button>
    );
  }

  if (derivedAgentStatus === 'authorizing') {
    return (
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            Waiting for approval…
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-44 p-1">
          <button
            type="button"
            className={menuItemClass}
            onClick={() => {
              setMenuOpen(false);
              openSignInDialog();
            }}
          >
            Reopen sign-in
          </button>
          <button
            type="button"
            className={menuItemClass}
            onClick={() => {
              setMenuOpen(false);
              closeSignInDialog();
            }}
          >
            Cancel
          </button>
        </PopoverContent>
      </Popover>
    );
  }

  // signed-in | expiring
  const expiring = derivedAgentStatus === 'expiring';

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <span
            className={cn(
              'size-1.5 rounded-full',
              expiring ? 'bg-amber-500' : 'bg-emerald-500',
            )}
          />
          <span className="hidden max-w-[16ch] truncate sm:inline">
            {agentLabel}
          </span>
          {minutesLeft != null && (
            <span
              className={cn(
                'text-xs',
                expiring ? 'text-amber-600' : 'text-muted-foreground',
              )}
            >
              · {hoursLeftLabel(minutesLeft)} left
            </span>
          )}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 p-1">
        <button
          type="button"
          className={menuItemClass}
          onClick={() => {
            setMenuOpen(false);
            reauthenticate();
          }}
        >
          Re-authenticate
        </button>
        <button
          type="button"
          className={menuItemClass}
          onClick={() => {
            setMenuOpen(false);
            signOut();
          }}
        >
          Sign out
        </button>
        {IS_DEV && (
          <button
            type="button"
            className={cn(menuItemClass, 'text-muted-foreground')}
            onClick={() => {
              setMenuOpen(false);
              forceExpire();
            }}
          >
            Force expire (dev)
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
