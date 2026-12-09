import 'server-only';
import { cache } from 'react';
import { authDatabaseModel } from '@/domain/database/models/auth';
import { cachedRead } from '@/server/cache/redis-cache';

export type AccountSummary = { name: string; email: string };

/**
 * Who a `createdBy` UUID is. `null` for anything that isn't an account
 * identity (`sysuser`, 24-hex ids, a deleted account) — callers show the raw
 * value. Redis sits under React `cache()` so repeat page loads skip Mongo.
 */
export const getAccountSummary = cache(
  async (identity: string): Promise<AccountSummary | null> =>
    cachedRead('account-summary', identity, async () => {
      const account = await authDatabaseModel('Account')
        .findOne({ identity })
        .select('name email')
        .lean()
        .exec();
      return account
        ? { name: account.name?.trim() ?? '', email: account.email ?? '' }
        : null;
    }),
);
