import { CompanyJobList } from '@/widgets/company-jobs';

export function CompanyJobsPage({ companyId, page }: { companyId: number; page: number }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-white px-5 py-8 md:py-12">
      <CompanyJobList companyId={companyId} page={page} />
    </main>
  );
}
