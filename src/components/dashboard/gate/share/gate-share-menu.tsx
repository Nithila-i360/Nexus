'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Share2 } from 'lucide-react';
import {
  getStoredGateStatuses,
  type StoredGateStatuses,
} from '@/actions/gate-device-status';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { copyPng, renderCardPng } from '@/lib/share/png';
import { GateSnapshotCard } from './gate-snapshot-card';
import { formatGateShare, type GateShareDevice } from './gate-share-text';

/** Share menu for the whole gate. Reads what the server already holds for its
 *  devices at click time; it never fetches a device. */
export function GateShareMenu({
  gateId,
  gateName,
  siteName,
  devices,
}: {
  gateId: string;
  gateName: string;
  siteName?: string;
  devices: GateShareDevice[];
}) {
  const [copied, setCopied] = useState(false);
  const [snapshot, setSnapshot] = useState<StoredGateStatuses | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  function flashCopied() {
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  /** Handed to the clipboard as a promise so Safari keeps the click's
   *  permission while the server answers. */
  async function copyText() {
    const text = getStoredGateStatuses(gateId).then(
      (stored) =>
        new Blob([formatGateShare({ gateName, siteName, devices, stored })], {
          type: 'text/plain',
        }),
    );
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': text }),
      ]);
      flashCopied();
    } catch {
      // Clipboard unavailable (insecure origin / denied): no-op.
    }
  }

  async function copyImage() {
    const png = (async () => {
      const stored = await getStoredGateStatuses(gateId);
      // Commit the off-screen card now so it can be photographed.
      flushSync(() => setSnapshot(stored));
      try {
        if (!cardRef.current) throw new Error('Snapshot card did not render.');
        return await renderCardPng(cardRef.current, { gateName, siteName });
      } finally {
        setSnapshot(null);
      }
    })();
    const copiedToClipboard = await copyPng(
      png,
      `${gateName.replace(/[^a-z0-9]+/gi, '-')}.png`,
    );
    if (copiedToClipboard) flashCopied();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" className="gap-1.5">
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
          <DropdownMenuItem onSelect={copyImage}>
            Copy as image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {snapshot && (
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 -left-[10000px]"
        >
          <GateSnapshotCard ref={cardRef} devices={devices} stored={snapshot} />
        </div>
      )}
    </>
  );
}
