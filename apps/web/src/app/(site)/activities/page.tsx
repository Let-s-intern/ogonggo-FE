import type { Metadata } from 'next';
import { ActivityListPage } from '@/views/activity-list';
import { parseActivityListQuery, type ActivitySearchParams } from '@/widgets/activity-list';

/** 시험 중인 화면이라 검색 엔진이 수집하지 않게 하고 헤더 메뉴와 사이트맵에도 넣지 않았다. */
export const metadata: Metadata = {
  title: '대외활동·공모전',
  description: '서포터즈·기자단·봉사단부터 공모전까지, 지금 모집 중인 활동을 모았어요.',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<ActivitySearchParams>;
}) {
  return <ActivityListPage {...parseActivityListQuery(await searchParams)} />;
}
