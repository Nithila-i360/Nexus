'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/composite/copy-button';

// Not read from the request — Proxifier auto-update is a per-machine
// setting an agent types into Proxifier itself once, so this only ever
// needs to be correct for wherever this app is actually reachable from.
const AUTO_UPDATE_URL = 'http://localhost:3000/api/proxifier/auto-profile/';

/**
 * Self-contained trigger + dialog for the one-time, per-machine Proxifier
 * Auto Update setup. Gate-independent (same URL for every gate), so it's
 * rendered from wherever makes sense — the dashboard header, or inside
 * "Connect with Proxifier" — each passing its own trigger as `children`,
 * with the dialog's own content defined once here.
 */
export function AutoUpdateSetupDialog({ children }: { children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Set up automatic updates</DialogTitle>
          <DialogDescription>
            Optional, one-time setup so Proxifier keeps this connection current
            on its own.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Proxifier will refresh this connection automatically the next time it
          starts — no need to redownload a profile by hand. If Proxifier is
          already running, use &quot;Update Now&quot; in that same dialog to
          refresh right away. Once set up, this covers every gate you connect
          to, not just this one.
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>
            In Proxifier, go to{' '}
            <span className="font-medium text-foreground">File</span>, then{' '}
            <span className="font-medium text-foreground">
              Profile Auto Update
            </span>
            .
          </li>
          <li>
            Turn on &quot;Update profile on start from a web server&quot;.
          </li>
          <li>
            Paste the address below, then choose &quot;Folder with multiple
            profiles&quot;.
          </li>
        </ol>
        <div className="flex max-w-full items-center gap-1 rounded-xl border bg-muted/70 px-2 py-1 text-sm">
          <code className="min-w-0 truncate text-xs">{AUTO_UPDATE_URL}</code>
          <CopyButton
            value={AUTO_UPDATE_URL}
            aria-label="Copy auto-update URL"
          />
        </div>
        <Image
          src="/guides/proxifier-auto-update-setup.png"
          alt="Proxifier's Profile Auto Update dialog with the URL field and Folder with multiple profiles option highlighted"
          width={480}
          height={300}
          className="h-auto w-full rounded-md border"
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button size="sm">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
