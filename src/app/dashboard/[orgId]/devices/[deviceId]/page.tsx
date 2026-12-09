import { notFound } from 'next/navigation';
import { DeviceView } from '@/components/dashboard/device/device-view';
import { getOrganisation } from '@/domain/organisations';
import { getOrgDevice } from '@/domain/devices';

/** A device reached without a gate — unpaired devices (333 in QA) only live here. */
export default async function OrgDevicePage({
  params,
}: PageProps<'/dashboard/[orgId]/devices/[deviceId]'>) {
  const { orgId, deviceId } = await params;
  const [organisation, device] = await Promise.all([
    getOrganisation(orgId),
    getOrgDevice(orgId, deviceId),
  ]);
  if (!organisation || !device) notFound();
  return <DeviceView orgId={orgId} device={device} context={null} />;
}
