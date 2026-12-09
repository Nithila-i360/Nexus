import { OrganisationList } from '@/components/dashboard/browse-lists';
import { listOrganisations } from '@/domain/organisations';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { Building2 } from 'lucide-react';

export default async function OrganisationsPage({
  searchParams,
}: PageProps<'/dashboard/organisations'>) {
  const { q } = await searchParams;
  const organisations = await listOrganisations(typeof q === 'string' ? q : '');
  return (
    <>
      <PageTitle
        title="Organisations"
        description="Browse the top level of the hierarchy."
        icon={Building2}
      />
      <OrganisationList items={organisations} />
    </>
  );
}
