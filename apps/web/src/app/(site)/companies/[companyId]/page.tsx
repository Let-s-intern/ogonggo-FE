import type { Metadata } from 'next';
import { fetchCompany } from '@/entities/company/api/companyHall';
import { CompanyDetailPage } from '@/views/company-detail';

type PageParams = { params: Promise<{ companyId: string }> };

/** 목록과 같이 검색엔진에 내지 않는다. 서비스 안에 이 화면으로 오는 링크는 아직 없고 주소로만 들어온다. */
export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { companyId } = await params;
  const company = await fetchCompany(Number(companyId));
  return {
    title: `${company.name} 기업 정보`,
    robots: { index: false, follow: false },
  };
}

/**
 * `companyId` 가 숫자가 아니면 `NaN` 조회가 되어 없는 회사와 같은 404 로 끝난다(공고 상세와 같은 규칙).
 * 기능 플래그 `company_hall` 이 꺼져 있어도 주소로는 열린다(`companyHallFlag.ts`).
 */
export default async function Page({ params }: PageParams) {
  const { companyId } = await params;
  return <CompanyDetailPage companyId={Number(companyId)} />;
}
