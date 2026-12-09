import 'server-only';
import { redirect, RedirectType } from 'next/navigation';
import { getActiveConnection } from './database/connection';
import { routes } from '@/lib/routes';

export function redirectIfDatabaseConnected() {
  const connection = getActiveConnection();
  if (connection) redirect(routes.overview(), RedirectType.replace);
}

export function requireActiveDatabaseConnection() {
  const connection = getActiveConnection();
  if (!connection) redirect(routes.connect(), RedirectType.replace);
}
