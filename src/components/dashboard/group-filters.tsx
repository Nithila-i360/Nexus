import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
  GroupMemberKindFacet,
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

/**
 * Selects which membership kind to show. Options are the kinds present on the
 * group, read from the database; "All kinds" removes the filter.
 */
export function GroupMemberKindFilter({
  kind,
  kinds,
}: {
  kind: string | null;
  kinds: GroupMemberKindFacet[];
}) {
  const unknownKind =
    kind && !kinds.some((facet) => facet.kind === kind) ? kind : null;
  return (
    <form method="get" className="flex items-center gap-2">
      <select
        name="memberKind"
        defaultValue={kind ?? ''}
        aria-label="Membership kind"
        className={selectClass}
      >
        <option value="">All kinds</option>
        {kinds.map((facet) => (
          <option key={facet.kind} value={facet.kind}>
            {facet.kind} ({facet.count})
          </option>
        ))}
        {unknownKind && <option value={unknownKind}>{unknownKind}</option>}
      </select>
      <Button type="submit" variant="secondary" size="sm">
        Apply
      </Button>
    </form>
  );
}
