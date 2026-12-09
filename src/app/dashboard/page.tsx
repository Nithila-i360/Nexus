import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Columns3,
  Cpu,
  LayoutGrid,
  MapPin,
  Users,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { getOverviewCounts } from '@/domain/overview';
import { routes } from '@/lib/routes';

export default async function OverViewPage() {
  const data = await getOverviewCounts();
  const primaryCounts = [
    {
      label: 'Organisations',
      value: data.organisations,
      detail: `${data.groups} access groups`,
      icon: Building2,
      href: routes.organisations(),
    },
    {
      label: 'Sites',
      value: data.sites,
      detail: `${data.enabledSites} enabled`,
      icon: MapPin,
    },
    {
      label: 'Gates',
      value: data.gates,
      detail: `${data.integratedGates} integrated`,
      icon: Columns3,
    },
    {
      label: 'Devices',
      value: data.devices,
      detail: `${data.enabledDevices} enabled`,
      icon: Cpu,
    },
  ];
  const infrastructure = [
    {
      label: 'Enabled sites',
      value: data.enabledSites,
      total: data.sites,
      icon: MapPin,
    },
    {
      label: 'Integrated gates',
      value: data.integratedGates,
      total: data.gates,
      icon: Columns3,
    },
    {
      label: 'Active entry/exit pairs',
      value: data.activePairs,
      total: data.pairs,
      icon: ArrowLeftRight,
    },
    {
      label: 'Enabled devices',
      value: data.enabledDevices,
      total: data.devices,
      icon: Cpu,
    },
  ];

  return (
    <>
      <PageTitle
        title="Overview"
        description="A compact view of the connected database and its infrastructure."
        icon={LayoutGrid}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {primaryCounts.map(({ label, value, detail, icon: Icon, href }) => {
          const content = (
            <Card className="group h-full border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm text-muted-foreground">{label}</div>
                  <div className="mt-3 text-3xl font-bold tabular-nums">
                    {value}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {detail}
                  </div>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-4" />
                </span>
              </div>
            </Card>
          );
          return href ? (
            <Link key={label} href={href} className="min-w-0">
              {content}
            </Link>
          ) : (
            <div key={label} className="min-w-0">
              {content}
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <Card className="border shadow-sm">
          <CardHeader className="border-b">
            <CardTitle>Infrastructure status</CardTitle>
            <CardDescription>
              Configuration ratios calculated directly from stored records.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            {infrastructure.map((item) => (
              <InfrastructureMetric key={item.label} {...item} />
            ))}
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="border-b">
            <CardTitle>Relationships</CardTitle>
            <CardDescription>
              Supporting records connecting the hierarchy.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <RelationshipCount
                label="Access groups"
                value={data.groups}
                icon={Users}
              />
              <RelationshipCount
                label="Device pairs"
                value={data.pairs}
                icon={ArrowLeftRight}
              />
            </div>
            <div className="space-y-2 border-t pt-4">
              <QuickLink
                href={routes.organisations()}
                label="Browse organisations"
                icon={Building2}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function InfrastructureMetric({
  label,
  value,
  total,
  icon: Icon,
}: {
  label: string;
  value: number;
  total: number;
  icon: typeof MapPin;
}) {
  const percent = total === 0 ? 0 : Math.round((value / total) * 100);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <Icon className="size-4 shrink-0 text-primary" />
          <span>{label}</span>
        </span>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {value}/{total}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-1.5 text-right text-xs tabular-nums text-muted-foreground">
        {percent}%
      </div>
    </div>
  );
}

function RelationshipCount({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: typeof Users;
}) {
  return (
    <div className="rounded-2xl bg-muted/60 p-4">
      <Icon className="size-4 text-primary" />
      <div className="mt-3 text-2xl font-bold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function QuickLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm font-medium transition-colors hover:bg-muted"
    >
      <Icon className="size-4 text-primary" />
      <span className="flex-1">{label}</span>
      <ArrowRight className="size-4 text-muted-foreground" />
    </Link>
  );
}
