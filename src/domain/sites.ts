import 'server-only';
import { cache } from 'react';
import { coreDatabaseModel, type SiteDoc } from '@/domain/database/models/core';
import { isObjectId } from '@/domain/database/ids';
import { EMPTY_PAGE, keysetPage, PAGE_SIZE } from '@/domain/database/cursor';

/** Scoped by its org, so a site id under the wrong org in the URL is `null`. */
export const getSite = cache(async (orgId: string, siteId: string) =>
  isObjectId(orgId) && isObjectId(siteId)
    ? coreDatabaseModel('Site')
        .findOne({ _id: siteId, organization: orgId })
        .lean()
        .exec()
    : null,
);

/** Up to 509 per org in QA, so paginated. */
export const listSites = cache(async (orgId: string, cursor: string) =>
  isObjectId(orgId)
    ? keysetPage<SiteDoc>(
        coreDatabaseModel('Site'),
        { organization: orgId },
        { field: 'name', scope: `sites:${orgId}`, cursor, limit: PAGE_SIZE },
      )
    : EMPTY_PAGE,
);

export const countSites = cache(async (orgId: string) =>
  isObjectId(orgId)
    ? coreDatabaseModel('Site').countDocuments({ organization: orgId }).exec()
    : 0,
);

/** The site's tags, keyed by the site ids so it reuses the cached getSite. */
export const listSiteTags = cache(async (orgId: string, siteId: string) => {
  const site = await getSite(orgId, siteId);
  return site?.tags?.length
    ? coreDatabaseModel('Tag')
        .find({ _id: { $in: site.tags } })
        .lean()
        .exec()
    : [];
});
