import { AboutCalendar } from '@/widgets/about-calendar';
import { AboutClosingSoon } from '@/widgets/about-closing-soon';
import { AboutFilm, AboutHero } from '@/widgets/about-hero';
import { AboutOutro } from '@/widgets/about-outro';
import { StepScroll } from './StepScroll';

/**
 * 서비스 소개 페이지(이슈 #18). 말하는 것은 하나다 — 스크랩하면 마감을 놓치지 않는다. 버튼은 마지막에 하나, 첫 스크랩으로 보낸다.
 * 다른 기능을 나열하지 않는다.
 *
 * 헤더·푸터가 붙지 않는다 — `(site)` 그룹 밖에 있어 그 레이아웃을 타지 않는다.
 */
export function AboutPage() {
  return (
    <main className="overflow-x-clip bg-white">
      <StepScroll>
        <AboutHero />
        <AboutFilm />
        <AboutCalendar />
        <AboutClosingSoon />
        <AboutOutro />
      </StepScroll>
    </main>
  );
}
