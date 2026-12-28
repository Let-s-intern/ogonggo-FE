import type { Metadata } from 'next';
import { AboutPage } from '@/views/about';

/** 아래 통계 숫자를 한 시간마다 다시 받는다(`widgets/about-stats/api/fetchRecruitingCounts.ts`). */
export const revalidate = 3600;

/**
 * 아직 검색에 걸리지 않게 막아 둔다. 색인을 열기로 하면 `robots`를 지우고 `openGraph`에 이 페이지용
 * 제목·설명을 넣는다(루트 레이아웃의 기본값은 서비스 전체 설명이다).
 */
export const metadata: Metadata = {
  title: '서비스 소개',
  description: '채용공고와 부트캠프, 사이드 프로젝트 모집글을 오공고에서 한 번에 볼 수 있어요.',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AboutPage />;
}
