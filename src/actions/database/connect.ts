'use server';

import { redirect } from 'next/navigation';

import {
  AlreadyConnectedError,
  connect,
  ConnectionBusyError,
} from '@/server/database/connection';
import { rememberUri } from '@/server/database/keychain';
import { routes } from '@/lib/routes';

type ConnectDatabaseState = {
  error?: string;
};

export async function connectDatabase(
  _previousState: ConnectDatabaseState,
  formData: FormData,
): Promise<ConnectDatabaseState> {
  const uri = formData.get('uri');

  if (typeof uri !== 'string' || !uri.trim()) {
    return {
      error: 'MongoDB URI is required.',
    };
  }

  const trimmed = uri.trim();
  try {
    await connect(trimmed);
  } catch (error) {
    if (error instanceof AlreadyConnectedError) {
      return {
        error:
          'Already connected to a database. Leave first to connect to a different one.',
      };
    }
    if (error instanceof ConnectionBusyError) {
      return { error: 'A connection is already in progress.' };
    }
    console.error('Failed to connect to MongoDB:', error);

    return {
      error: 'Failed to connect to MongoDB. Check the URI and credentials.',
    };
  }

  rememberUri(trimmed);
  redirect(routes.overview());
}
