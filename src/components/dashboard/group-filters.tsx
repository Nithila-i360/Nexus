import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
  GroupMemberKind,
  GroupOrganisationFacet,
} from '@/domain/groups';

const selectClass =
  'h-9 rounded-3xl border border-transparent bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30';

/**
 * Server-rendered GET filters for the group list. Using a plain form (rather
 * than a client island) means search and organisation filtering work before
 * any JavaScript loads; the find-by-worker lookup is added separately.
 */
export function GroupFilters({
  orgs = [],
  org,
  query,
  resetHref,
  showOrganisation = true,
}: {
  orgs?: GroupOrganisationFacet[];
  org: string;
  query: string;
  resetHref: string;
  showOrganisation?: boolean;
}) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2">
      <Input
        name="q"
        defaultValue={query}
        placeholder="Search group name"
        aria-label="Search group name"
        className="max-w-xs"
      />
      {showOrganisation && (
        <select
          name="org"
          defaultValue={org}
          aria-label="Filter by organisation"
          className={selectClass}
        >
          <option value="all">All organisations</option>
          {orgs.map((facet) => (
            <option key={facet.id} value={facet.id}>
              {facet.name} ({facet.count})
            </option>
          ))}
        </select>
      )}
      <Button type="submit" variant="secondary" size="sm">
        Search
      </Button>
      {(query || (showOrganisation && org !== 'all')) && (
        <Button asChild variant="ghost" size="sm">
          <Link href={resetHref}>Reset</Link>
        </Button>
      )}
    </form>
  );
}

/** Toggles a group's member table between real staff and job-role rows. */
export function GroupMemberKindFilter({ kind }: { kind: GroupMemberKind }) {
  return (
    <form method="get" className="flex items-center gap-2">
      <select
        name="memberKind"
        defaultValue={kind}
        aria-label="Membership kind"
        className={selectClass}
      >
        <option value="USER">Staff memberships</option>
        <option value="JOB_ROLE">Job-role memberships</option>
      </select>
      <Button type="submit" variant="secondary" size="sm">
        Apply
      </Button>
    </form>
  );
}
