'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Check, Share2 } from 'lucide-react';
import type { LiveDeviceView } from '@/actions/live-device-view';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { copyPng, renderCardPng } from '@/lib/share/png';
import {
  formatDeviceShare,
  type DeviceShareContext,
} from '@/lib/share/device-text';

/** Share menu for one device's last fetched status. Disabled until there is a
 *  status to share; the menu itself never changes. */
export function DeviceShareMenu({
  context,
  data,
  cardRef,
}: {
  context: DeviceShareContext;
  data: LiveDeviceView | undefined;
  /** The card to photograph for "Copy as image". */
  cardRef: RefObject<HTMLElement | null>;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  function flashCopied() {
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  async function copyText() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(formatDeviceShare(context, data));
      flashCopied();
    } catch {
      // Clipboard unavailable (insecure origin / denied) — no-op.
    }
  }

  async function copyImage() {
    const card = cardRef.current;
    if (!card || !data) return;
    const copiedToClipboard = await copyPng(
      renderCardPng(card, context),
      `${context.title.replace(/[^a-z0-9]+/gi, '-')}.png`,
    );
    if (copiedToClipboard) flashCopied();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={!data}
        >
          {copied ? (
            <Check className="size-4 text-emerald-600" />
          ) : (
            <Share2 className="size-4" />
          )}
          Share
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={copyText}>Copy as text</DropdownMenuItem>
        <DropdownMenuItem onSelect={copyImage}>Copy as image</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
