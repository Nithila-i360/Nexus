import Link from 'next/link';
import { ChevronRight, LayoutGrid } from 'lucide-react';
import { routes } from '@/lib/routes';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function DashboardBreadcrumb({
  items = [],
}: {
  items?: BreadcrumbItem[];
}) {
  const all = [{ label: 'Overview', href: routes.overview() }, ...items];
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {all.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            className="flex items-center gap-1"
          >
            {index > 0 && <ChevronRight className="size-4" aria-hidden />}
            {index === 0 && <LayoutGrid className="size-3.5" aria-hidden />}
            {item.href && index < all.length - 1 ? (
              <Link className="hover:text-foreground" href={item.href}>
                {item.label}
              </Link>
            ) : (
              <span
                className={
                  index === all.length - 1 ? 'text-foreground' : undefined
                }
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
