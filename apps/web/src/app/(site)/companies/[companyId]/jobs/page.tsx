import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchCompany } from '@/entities/company/api/companyHall';
import { COMPANY_HALL_FLAG } from '@/entities/company/model/companyHallFlag';
import { isFeatureEnabled } from '@/shared/api/featureFlag.server';
import { CompanyJobsPage } from '@/views/company-jobs';
import { parseCompanyJobsPage } from '@/widgets/company-jobs';

type PageProps = {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<{ page?: string }>;
};

/** 기업 상세와 같이 검색엔진에 내지 않는다. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  if (!(await isFeatureEnabled(COMPANY_HALL_FLAG))) {
    notFound();
  }
  const { companyId } = await params;
  const company = await fetchCompany(Number(companyId));
  return {
    title: `${company.name} 채용공고`,
    robots: { index: false, follow: false },
  };
}

/**
 * 한 회사의 모집 중인 공고 전체. 기업 상세의 `채용 중인 공고` 카드가 네 건만 보여 그 `전체 보기` 가 여기로 온다.
 * 기능 플래그 `company_hall` 이 꺼져 있거나 없는 회사면 404 다(기업 상세와 같은 규칙).
 */
export default async function Page({ params, searchParams }: PageProps) {
  if (!(await isFeatureEnabled(COMPANY_HALL_FLAG))) {
    notFound();
  }
  const [{ companyId }, { page }] = await Promise.all([params, searchParams]);
  return <CompanyJobsPage companyId={Number(companyId)} page={parseCompanyJobsPage(page)} />;
}
