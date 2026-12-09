import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { NexusLogo } from '@/components/composite/NexusLogo';
import ConnectForm from '@/components/connection/connect-form';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { redirectIfDatabaseConnected } from '@/server/session';
import { readRememberedUri } from '@/server/database/keychain';
import {
  ConnectionCancelledError,
  connect,
} from '@/server/database/connection';
import { routes } from '@/lib/routes';
import { useDifferentUri } from '@/actions/database/use-different-uri';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Nexus | Connect Database',
  description: 'Connect nexus to the database',
};

export default async function ConnectPage({
  searchParams,
}: PageProps<'/connect'>) {
  // `?manual=1` — the agent opted out of auto-connect ("Use a different
  // URI", or after leaving). Only skips auto-connect; never mutates state.
  const manual = (await searchParams).manual === '1';
  redirectIfDatabaseConnected();
  const rememberedUri = readRememberedUri();

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center">
      {/* Top right corner logo */}
      <header className="absolute right-4 top-4 z-10 sm:right-8 sm:top-6">
        <Card className="pb-1 pt-2 animate-in slide-in-from-right">
          <CardContent className="px-2">
            <NexusLogo size="sm" showText={true} badge="v1.0" />
          </CardContent>
        </Card>
      </header>

      <Card className="w-full max-w-100 animate-in zoom-in delay-150">
        <CardHeader>
          <CardTitle>Welcome to Nexus</CardTitle>
          <CardDescription>
            Enter your MongoDB database connection credentials to enter nexus.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {rememberedUri && !manual ? (
            <Suspense fallback={<AutoConnecting />}>
              <AutoConnect uri={rememberedUri} />
            </Suspense>
          ) : (
            <ConnectForm initialUri={rememberedUri} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Connects with the keychain's URI on a fresh start; falls back to the
 *  prefilled form, with the error, if that fails. */
async function AutoConnect({ uri }: { uri: string }) {
  try {
    await connect(uri);
  } catch (error) {
    // Cancelled via "Use a different URI" — the agent already left this
    // stream for the manual form.
    if (error instanceof ConnectionCancelledError) return null;
    console.error('Auto-connect to MongoDB failed:', error);
    return (
      <ConnectForm
        initialUri={uri}
        initialError="Failed to connect to MongoDB. Check the URI and credentials."
      />
    );
  }
  redirect(routes.overview());
}

function AutoConnecting() {
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Connecting to your last database…
      </div>
      <form action={useDifferentUri} className="w-full">
        <Button type="submit" variant="outline" className="w-full">
          Use a different URI
        </Button>
      </form>
    </div>
  );
}
