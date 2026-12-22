import type { Metadata } from 'next';
import { requireCompanyHall } from '@/entities/company/api/companyHall';
import { CompanyListPage } from '@/views/company-list';
import { parseCompanyListQuery } from '@/widgets/company-list';

/**
 * 기능 플래그 `company_hall` 로 켜고 끄는 화면이라 검색엔진에 내지 않는다. `app/sitemap.ts` 에도 더하지 않는다.
 * 플래그가 꺼져 있으면 404 다(`requireCompanyHall`).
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
  await requireCompanyHall();
  return <CompanyListPage {...parseCompanyListQuery(await searchParams)} />;
}
