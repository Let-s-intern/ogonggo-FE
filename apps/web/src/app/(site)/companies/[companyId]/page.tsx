import type { Metadata } from 'next';
import { fetchCompany, requireCompanyHall } from '@/entities/company/api/companyHall';
import { CompanyDetailPage } from '@/views/company-detail';

type PageParams = { params: Promise<{ companyId: string }> };

/** 목록과 같이 검색엔진에 내지 않는다. 플래그가 꺼져 있으면 회사를 읽기 전에 404 다. */
export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  await requireCompanyHall();
  const { companyId } = await params;
  const company = await fetchCompany(Number(companyId));
  return {
    title: `${company.name} 기업 정보`,
    robots: { index: false, follow: false },
  };
}

/** `companyId` 가 숫자가 아니면 `NaN` 조회가 되어 없는 회사와 같은 404 로 끝난다(공고 상세와 같은 규칙). */
export default async function Page({ params }: PageParams) {
  await requireCompanyHall();
  const { companyId } = await params;
  return <CompanyDetailPage companyId={Number(companyId)} />;
}
