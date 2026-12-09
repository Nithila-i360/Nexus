'use client';

import { connectDatabase } from '@/actions/database/connect';
import { Badge } from '@/components/ui/badge';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useActionState, useState } from 'react';

export default function ConnectForm({
  initialUri,
  initialError,
}: {
  /** Last-remembered URI, read server-side from the OS keychain — see
   *  `server/database/keychain.ts`. */
  initialUri: string | null;
  /** Shown before any submit — e.g. the failed auto-connect's error. */
  initialError?: string;
}) {
  const [state, formAction, pending] = useActionState(connectDatabase, {
    error: initialError,
  });
  const [prefilled, setPrefilled] = useState(Boolean(initialUri));

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field data-invalid={!!state.error}>
        <FieldLabel htmlFor="uri" className="w-full justify-between">
          MongoDB URI
          {prefilled && <Badge>Prefilled from last connection</Badge>}
        </FieldLabel>
        <Input
          id="uri"
          name="uri"
          type="password"
          autoComplete="current-password"
          defaultValue={initialUri ?? undefined}
          onChange={() => setPrefilled(false)}
          placeholder="mongodb://user:password@host:27017/database"
          required
        />
        <FieldDescription>
          Enter the connection string for the MongoDB database.
        </FieldDescription>
        {state.error && <FieldError>{state.error}</FieldError>}
      </Field>

      <Button type="submit" disabled={pending}>
        {pending ? 'Connecting...' : 'Connect'}
      </Button>
    </form>
  );
}
