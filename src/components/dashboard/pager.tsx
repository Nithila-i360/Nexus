import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * Prev/Next links for a keyset page. The cursor rides in `param`; every
 * other current search param is kept, so two paginated lists (or a list
 * plus its filters) on one page don't reset each other.
 */
export function Pager({
  param,
  next,
  prev,
  searchParams,
}: {
  param: string;
  next: string | null;
  prev: string | null;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  if (!next && !prev) return null;
  const href = (token: string) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams))
      if (typeof value === 'string' && key !== param) params.set(key, value);
    params.set(param, token);
    return `?${params}`;
  };
  return (
    <nav className="flex justify-center gap-2 pt-3" aria-label="Pagination">
      {[
        { label: 'Previous', token: prev },
        { label: 'Next', token: next },
      ].map(({ label, token }) =>
        token ? (
          <Button key={label} variant="secondary" size="sm" asChild>
            <Link href={href(token)} scroll={false}>
              {label}
            </Link>
          </Button>
        ) : (
          <Button key={label} variant="secondary" size="sm" disabled>
            {label}
          </Button>
        ),
      )}
    </nav>
  );
}
