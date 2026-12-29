import type { Metadata } from 'next';
import { CompanyPosts, parseCompanyPostsQuery } from '@/widgets/company-posts';

export const metadata: Metadata = { title: '대외활동 · 공모전' };

/** 기업 회원의 대외활동·공모전 목록. 페이지가 주소에 있다(`widgets/company-posts/lib/query.ts`). */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  return <CompanyPosts query={parseCompanyPostsQuery('activities', await searchParams)} />;
}
