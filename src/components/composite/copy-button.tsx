'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from 'cn';

interface CopyButtonProps {
  value: string;
  className?: string;
  'aria-label'?: string;
}

/**
 * Small ghost icon button that copies `value` to the clipboard and shows a
 * short-lived check mark. `navigator.clipboard` throws on insecure origins
 * and when permission is denied, so the write is guarded — a failure just
 * leaves the icon unchanged.
 */
export function CopyButton({
  value,
  className,
  'aria-label': ariaLabel = 'Copy to clipboard',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (insecure origin / denied) — no-op.
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      className={cn('rounded-lg', className)}
      aria-label={ariaLabel}
      disabled={!value}
      onClick={handleCopy}
      data-share-exclude
    >
      {copied ? <Check className="text-emerald-600" /> : <Copy />}
    </Button>
  );
}
