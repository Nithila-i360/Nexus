'use server';

import { redirect } from 'next/navigation';
import { cancel } from '@/server/database/connection';
import { routes } from '@/lib/routes';

/** "Use a different URI" while auto-connecting: drop the in-flight attempt,
 *  then show the manual form. If the attempt already won, `cancel` is a
 *  no-op and `/connect` redirects into the dashboard. */
export async function useDifferentUri(): Promise<never> {
  cancel();
  redirect(routes.connect(true));
}
