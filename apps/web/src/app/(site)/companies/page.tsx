import type { Metadata } from 'next';
import { CompanyListPage } from '@/views/company-list';
import { parseCompanyListQuery } from '@/widgets/company-list';

/**
 * 내부 확인용 목록이다. 메뉴 어디에도 걸지 않고 주소로만 연다(사용자 결정, 2026-12-22). 검색엔진에 내지 않고
 * `app/sitemap.ts` 에도 더하지 않는다. 기능 플래그는 두지 않는다 — 링크가 없는 것으로 충분하다고 정했다.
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
  return <CompanyListPage {...parseCompanyListQuery(await searchParams)} />;
}
