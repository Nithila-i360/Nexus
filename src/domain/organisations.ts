import 'server-only';
import { cache } from 'react';
import {
  coreDatabaseModel,
  type GroupDoc,
} from '@/domain/database/models/core';
import { isObjectId } from '@/domain/database/ids';
import { EMPTY_PAGE, keysetPage, PAGE_SIZE } from '@/domain/database/cursor';

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getOrganisation = cache(async (orgId: string) =>
  isObjectId(orgId)
    ? coreDatabaseModel('Organisation').findOne({ _id: orgId }).lean().exec()
    : null,
);

/** Every organisation (32 in QA, so unpaginated), optionally filtered by name/ticker/tenant. */
export const listOrganisations = cache(async (query: string) => {
  const search = escapeRegex(query.trim().slice(0, 120));
  const filter = search
    ? {
        $or: ['name', 'ticker', 'tenant'].map((field) => ({
          [field]: { $regex: search, $options: 'i' },
        })),
      }
    : {};
  return coreDatabaseModel('Organisation')
    .find(filter)
    .sort({ name: 1, _id: 1 })
    .lean()
    .exec();
});

/** Up to 1147 per org in QA, so paginated. */
export const listGroups = cache(async (orgId: string, cursor: string) =>
  isObjectId(orgId)
    ? keysetPage<GroupDoc>(
        coreDatabaseModel('Group'),
        { organization: orgId },
        { field: 'name', scope: `groups:${orgId}`, cursor, limit: PAGE_SIZE },
      )
    : EMPTY_PAGE,
);

export const countGroups = cache(async (orgId: string) =>
  isObjectId(orgId)
    ? coreDatabaseModel('Group').countDocuments({ organization: orgId }).exec()
    : 0,
);
