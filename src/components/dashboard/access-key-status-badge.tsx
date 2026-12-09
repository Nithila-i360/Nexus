import { Badge } from '@/components/ui/badge';
import type { AccessKeyDisplayStatus } from '@/domain/access-keys';

export const badgeClass =
  'border-none px-2.5 py-0.5 text-xs font-medium rounded-full';

const STATUS_BADGES: Record<
  Exclude<AccessKeyDisplayStatus, 'UNKNOWN'>,
  { label: string; className: string }
> = {
  ACTIVE: { label: 'Active', className: 'bg-emerald-100 text-emerald-800' },
  EXPIRED: { label: 'Expired', className: 'bg-slate-100 text-slate-700' },
  NOT_YET_VALID: {
    label: 'Not yet valid',
    className: 'bg-sky-100 text-sky-800',
  },
  SUSPENDED: { label: 'Suspended', className: 'bg-red-100 text-red-800' },
  PARENT_INACTIVE: {
    label: 'Inactive',
    className: 'bg-amber-100 text-amber-800',
  },
};

/** An access key's display status (`accessKeyDisplayStatus`); UNKNOWN shows the raw `status`. */
export function AccessKeyStatusBadge({
  status,
  rawStatus,
}: {
  status: AccessKeyDisplayStatus;
  rawStatus: string | null | undefined;
}) {
  const { label, className } =
    status === 'UNKNOWN'
      ? {
          label: rawStatus || 'Unknown',
          className: 'bg-slate-100 text-slate-700',
        }
      : STATUS_BADGES[status];
  return (
    <Badge variant="outline" className={`${badgeClass} ${className}`}>
      {label}
    </Badge>
  );
}
