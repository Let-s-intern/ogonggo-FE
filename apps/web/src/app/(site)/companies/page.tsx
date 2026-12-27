import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { COMPANY_HALL_FLAG } from '@/entities/company/model/companyHallFlag';
import { isFeatureEnabled } from '@/shared/api/featureFlag.server';
import { CompanyListPage } from '@/views/company-list';
import { parseCompanyListQuery } from '@/widgets/company-list';

/**
 * 내부 확인용 목록이다. 메뉴 어디에도 걸지 않고 주소로만 연다(사용자 결정, 2026-12-22). 검색엔진에 내지 않고
 * `app/sitemap.ts` 에도 더하지 않는다. 기능 플래그 `company_hall` 이 꺼져 있으면 404 다(사용자 결정, 2026-12-23).
 */
export const metadata: Metadata = {
  title: '기업관',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  // 플래그보다 먼저 읽어야 한다. 플래그가 꺼진 채 빌드하면 `searchParams` 를 읽기 전에 404 로 끝나 정적 페이지로 굳고,
  // 켠 뒤 다시 만들 때 `DYNAMIC_SERVER_USAGE` 로 실패해 다음 배포까지 404 가 남는다(2026-12-27 운영).
  const query = parseCompanyListQuery(await searchParams);
  if (!(await isFeatureEnabled(COMPANY_HALL_FLAG))) {
    notFound();
  }
  return <CompanyListPage {...query} />;
}
