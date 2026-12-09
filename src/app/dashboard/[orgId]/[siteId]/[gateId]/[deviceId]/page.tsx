import { notFound } from 'next/navigation';
import { DeviceView } from '@/components/dashboard/device/device-view';
import { getOrganisation } from '@/domain/organisations';
import { getSite } from '@/domain/sites';
import { getGate } from '@/domain/gates';
import { getGateDevice } from '@/domain/devices';

export default async function GateDevicePage({
  params,
}: PageProps<'/dashboard/[orgId]/[siteId]/[gateId]/[deviceId]'>) {
  const { orgId, siteId, gateId, deviceId } = await params;
  // Validates the whole chain; the device must sit in one of this gate's pairs.
  const [organisation, site, gate, seen] = await Promise.all([
    getOrganisation(orgId),
    getSite(orgId, siteId),
    getGate(siteId, gateId),
    getGateDevice(gateId, deviceId),
  ]);
  if (!organisation || !site || !gate || !seen) notFound();

  return (
    <DeviceView
      orgId={orgId}
      device={seen.device}
      context={{ siteId, gate, pair: seen.pair, partner: seen.partner }}
    />
  );
}
