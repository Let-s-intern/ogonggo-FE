import { CompanyDetailView } from '@/widgets/company-detail';

export function CompanyDetailPage({ companyId }: { companyId: number }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-white px-5 pt-4 pb-20 md:py-10">
      <CompanyDetailView companyId={companyId} />
    </main>
  );
}
