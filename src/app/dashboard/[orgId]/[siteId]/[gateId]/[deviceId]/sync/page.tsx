import { notFound } from 'next/navigation';
import { Users } from 'lucide-react';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { DeviceSyncReportView } from '@/components/dashboard/device/device-sync-report-view';
import { getOrganisation } from '@/domain/organisations';
import { getSite } from '@/domain/sites';
import { getGate } from '@/domain/gates';
import { getGateDevice } from '@/domain/devices';
import { isIsapiPollableKind } from '@/domain/gate-connectivity';

export default async function DeviceSyncReportPage({
  params,
}: PageProps<'/dashboard/[orgId]/[siteId]/[gateId]/[deviceId]/sync'>) {
  const { orgId, siteId, gateId, deviceId } = await params;
  // Same chain check as the device page: the device must sit in this gate's
  // pairs, and only kinds nexus reads over ISAPI have a report.
  const [organisation, site, gate, seen] = await Promise.all([
    getOrganisation(orgId),
    getSite(orgId, siteId),
    getGate(siteId, gateId),
    getGateDevice(gateId, deviceId),
  ]);
  if (
    !organisation ||
    !site ||
    !gate ||
    !seen ||
    !isIsapiPollableKind(seen.device.kind)
  )
    notFound();

  return (
    <>
      <div className="my-4">
        <PageTitle
          title={`${seen.device.name}: sync report`}
          description={`${gate.name} · ${site.name}${
            seen.device.accessControllerIp
              ? ` · ${seen.device.accessControllerIp}`
              : ''
          }`}
          icon={Users}
        />
      </div>
      <DeviceSyncReportView
        orgId={orgId}
        siteId={siteId}
        gateId={gateId}
        deviceId={deviceId}
      />
    </>
  );
}
