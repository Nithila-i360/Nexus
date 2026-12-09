import Link from 'next/link';
import { Cpu } from 'lucide-react';

import { ActionsRangeProvider } from '@/components/dashboard/actions/composites/actions-range-provider';
import { DeviceActionsKpiSection } from '@/components/dashboard/actions/composites/device-actions-kpi-section';
import { ActionsTableSection } from '@/components/dashboard/actions/composites/actions-table-section';
import { DetailCard, MetadataCard } from '@/components/dashboard/details';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { TunnelControl } from '@/components/dashboard/tunnel/tunnel-control';
import { DeviceOnlineIndicator } from '@/components/dashboard/live-status/device-online-indicator';
import { getDeviceActionTotals } from '@/domain/actions';
import { getProvisioning } from '@/domain/devices';
import { TUNNEL_CAPABLE_KIND } from '@/domain/tunnel-identity';
import { isIsapiPollableKind } from '@/domain/gate-connectivity';
import type { DeviceDoc, GateDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';
import { routes } from '@/lib/routes';
import { formatDate } from '@/lib/utils';
import { DeviceConnectivityStatus } from './device-connectivity-status';

/** Present when the device is reached through a gate it's paired at. */
export interface DeviceGateContext {
  siteId: string;
  gate: GateDoc;
  pair: Pair;
  partner: DeviceDoc | null;
}

/** The device page body, shared by the gate-scoped and org-level routes. */
export async function DeviceView({
  orgId,
  device,
  context,
}: {
  orgId: string;
  device: DeviceDoc;
  context: DeviceGateContext | null;
}) {
  const deviceId = device._id.toString();
  const gateId = context?.gate._id.toString() ?? null;
  const gateHref =
    context && gateId ? routes.gate(orgId, context.siteId, gateId) : null;
  const [{ thing, certificate }, initialActionTotals] = await Promise.all([
    device.thingName
      ? getProvisioning(device.thingName)
      : { thing: null, certificate: null },
    context
      ? getDeviceActionTotals(deviceId, 'pastWeek')
      : { all: 0, entry: 0, exit: 0 },
  ]);

  const pair = context?.pair;
  const role =
    pair?.entry === deviceId
      ? 'Entry'
      : pair?.exit === deviceId
        ? 'Exit'
        : null;
  const partner = context?.partner;
  const hasConnectivity =
    device.kind === TUNNEL_CAPABLE_KIND ||
    (Boolean(context) && isIsapiPollableKind(device.kind));
  const accessTypes = device.supportedAccessTypes ?? [];

  // Only the fields a support agent actually reaches for: which physical
  // role this plays, its network identity, and what it can authenticate
  // with. Provisioning/certificate status stay here since "can this device
  // authenticate at all" is a first-line question; the rest of the
  // provisioning plumbing (serials, batch codes, cert ARNs) is folded below
  // instead of cut, since support does occasionally need it.
  const detailItems = [
    ...(role && context
      ? [
          { label: 'Role', value: role },
          {
            label: 'Partner',
            value: partner ? (
              <Link
                className="text-primary hover:underline"
                href={routes.device(
                  orgId,
                  context.siteId,
                  context.gate._id.toString(),
                  partner._id.toString(),
                )}
              >
                {partner.name}
              </Link>
            ) : (
              '—'
            ),
          },
          { label: 'Active', value: pair?.active ? 'Yes' : 'No' },
          ...(role === 'Entry' && pair?.entryLabel
            ? [{ label: 'Entry label', value: pair.entryLabel }]
            : []),
          ...(role === 'Exit' && pair?.exitLabel
            ? [{ label: 'Exit label', value: pair.exitLabel }]
            : []),
        ]
      : []),
    { label: 'Serial number', value: device.serialNo },
    { label: 'Brand', value: device.brand },
    ...(device.kind === TUNNEL_CAPABLE_KIND
      ? [
          { label: 'Thing name', value: device.thingName },
          {
            label: 'IoT provisioning',
            value: thing ? thing.status : 'Standby',
          },
          {
            label: 'Certificate',
            value: certificate ? certificate.status : 'Not issued',
          },
        ]
      : [{ label: 'Access controller IP', value: device.accessControllerIp }]),
    ...(accessTypes.length
      ? [{ label: 'Access types', value: accessTypes.join(', ') }]
      : []),
    { label: 'Created', value: formatDate(device.createdAt) },
    { label: 'Updated', value: formatDate(device.updatedAt) },
  ];

  return (
    <>
      <PageTitle
        title={device.name}
        description={`${device.brand ?? ''} ${device.kind}`.trim()}
        status={device.status}
        icon={Cpu}
        iconSlot={
          hasConnectivity ? (
            <DeviceOnlineIndicator
              deviceId={deviceId}
              kind={device.kind}
              fallbackIcon={<Cpu className="size-5" />}
              gateId={gateId}
            />
          ) : undefined
        }
      />
      {device.kind === TUNNEL_CAPABLE_KIND && (
        <TunnelControl
          deviceId={deviceId}
          gate={
            context && gateHref
              ? { name: context.gate.name, href: gateHref }
              : null
          }
        />
      )}
      <DetailCard title="Details" items={detailItems} />
      {context &&
        gateId &&
        gateHref &&
        role &&
        isIsapiPollableKind(device.kind) && (
          <DeviceConnectivityStatus
            gateId={gateId}
            gateName={context.gate.name}
            gateHref={gateHref}
            syncHref={routes.deviceSync(
              orgId,
              context.siteId,
              gateId,
              deviceId,
            )}
            deviceId={deviceId}
            deviceName={device.name}
            deviceIp={device.accessControllerIp ?? null}
            deviceKind={device.kind}
            role={role}
          />
        )}
      {(thing || certificate) && (
        <Accordion type="single" collapsible className="rounded-md border px-3">
          <AccordionItem value="provisioning" className="border-none">
            <AccordionTrigger>Provisioning details</AccordionTrigger>
            <AccordionContent>
              <dl className="grid gap-4 pb-2 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: 'Thing serial', value: thing?.serialNo },
                  { label: 'Batch code', value: thing?.batchCode },
                  { label: 'Certificate name', value: certificate?.name },
                  {
                    label: 'Certificate ARN',
                    value: certificate?.certificateArn,
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd className="mt-1 break-words text-sm">
                      {item.value || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
      <MetadataCard meta={device.meta} />

      {context && (
        <section>
          {/* 'All Time' NOT disabled here (unlike Site/Gate) — the
              `{entry,time}`/`{exit,time}` partial indexes make every
              range, including All Time, an equally targeted lookup for
              one device. */}
          <ActionsRangeProvider defaultRange="pastWeek">
            <DeviceActionsKpiSection
              scope={{ kind: 'device', deviceId }}
              initialTotals={initialActionTotals}
            />
            <ActionsTableSection
              scope={{
                kind: 'device',
                organizationId: orgId,
                siteId: context.siteId,
                deviceId,
              }}
              disableKindFilter
              columns={{
                user: true,
                userType: true,
                employer: true,
                jobRole: true,
                gate: false,
                device: false,
                kind: true,
                time: true,
              }}
            />
          </ActionsRangeProvider>
        </section>
      )}
    </>
  );
}
