import { FileText } from 'lucide-react';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { listOrganisations } from '@/domain/organisations';
import { listSavedReports } from '@/server/reports/store';
import { ActiveSitesReportClient } from './active-sites-report-client';

export default async function ActiveSitesReportPage() {
  const [organisations, initialHistory] = await Promise.all([
    listOrganisations(''),
    listSavedReports(),
  ]);
  const organisationOptions = organisations.map((org) => ({
    id: org._id.toString(),
    name: org.name,
  }));
  return (
    <>
      <PageTitle
        title="Active Sites Report"
        description="Organizations and sites with at least 5 active days in a given month."
        icon={FileText}
      />
      <ActiveSitesReportClient
        organisationOptions={organisationOptions}
        initialHistory={initialHistory}
      />
    </>
  );
}
