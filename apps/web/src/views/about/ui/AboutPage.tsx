import Link from 'next/link';
import { AboutClosingSoon } from '@/widgets/about-closing-soon';
import { AboutFit } from '@/widgets/about-fit';
import { AboutFilm, AboutHero } from '@/widgets/about-hero';
import { AboutOutro } from '@/widgets/about-outro';
import { StepScroll } from './StepScroll';

/**
 * 서비스 소개 페이지(이슈 #18). 말하는 것은 하나다 — 스크랩하면 마감을 놓치지 않는다. 행동 버튼은 마지막에 하나, 첫 스크랩으로 보낸다.
 * 그 밖에는
 * 지원해도 될지 가늠하는 자격 요건 체크 하나만 보여 주고, 다른 기능을 나열하지 않는다.
 *
 * 헤더·푸터가 붙지 않는다 — `(site)` 그룹 밖에 있어 그 레이아웃을 타지 않는다.
 */
export function AboutPage() {
  return (
    <main className="overflow-x-clip bg-white">
      <Link
        href="/"
        aria-label="닫고 홈으로"
        className="fixed top-4 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-900 shadow-[0_4px_20px_rgba(20,40,120,0.25)] transition-colors hover:bg-gray-100 sm:top-6 sm:right-6"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <StepScroll>
        <AboutHero />
        <AboutFilm />
        <AboutFit />
        <AboutClosingSoon />
        <AboutOutro />
      </StepScroll>
    </main>
  );
}
