import { AboutFeatures } from '@/widgets/about-features';
import { AboutHero } from '@/widgets/about-hero';
import { AboutMarquee } from '@/widgets/about-marquee';
import { AboutOutro } from '@/widgets/about-outro';
import { AboutStats } from '@/widgets/about-stats';

/**
 * 서비스 소개 페이지(이슈 #18). 소개 영상이 첫 화면이고, 아래에서 영상에 나온 기능을 하나씩 다시 보여 준다.
 *
 * 헤더·푸터가 붙지 않는다 — `(site)` 그룹 밖에 있어 그 레이아웃을 타지 않는다.
 *
 * 영상이 어두운 배경에서 시작해 흰 화면으로 뒤집히는 것과 맞춰, 첫 화면과 마지막 화면은 어둡고 가운데는 희다.
 */
export function AboutPage() {
  return (
    <main className="overflow-x-clip bg-white">
      <AboutHero />
      <AboutMarquee />
      <AboutFeatures />
      <AboutStats />
      <AboutOutro />
    </main>
  );
}
