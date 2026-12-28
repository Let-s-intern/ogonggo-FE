import Link from 'next/link';
import { AboutFilm } from './AboutFilm';

/** 첫 화면. 제목과 바로가기 아래에 소개 영상이 놓인다. 움직이는 것은 영상뿐이라 서버 컴포넌트로 둔다. */
export function AboutHero() {
  return (
    <section className="relative overflow-hidden bg-[#04060f] px-5 pt-16 pb-20 sm:px-8 sm:pt-24 sm:pb-32">
      {/* 영상 속 배경과 같은 빛. 영상 뒤에서 올라와 영상과 바탕이 한 화면으로 이어진다. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(ellipse_60%_70%_at_50%_100%,rgba(74,118,255,0.6),rgba(74,118,255,0)_100%)]"
      />

      <div className="relative mx-auto flex max-w-6xl flex-col items-center text-center">
        <span className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="" width={48} height={48} className="h-12 w-12" />
          <span className="text-xl font-bold text-white">오늘의 공고</span>
        </span>

        <h1 className="mt-8 text-display-36 leading-tight font-bold tracking-tight text-white sm:text-display-60">
          채용공고,
          <br className="sm:hidden" /> 여기서 한 번에 보세요
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-balance break-keep text-white/70 sm:text-lg">
          회사 채용 페이지를 하나씩 열어보지 않아도 돼요. 부트캠프와 사이드 프로젝트 모집글도 같이
          있어요.
        </p>
        <Link
          href="/"
          className="mt-8 rounded-full bg-blue-500 px-8 py-4 text-base font-semibold text-white shadow-lg shadow-blue-500/40 transition-colors hover:bg-blue-600"
        >
          공고 보러 가기
        </Link>

        <AboutFilm />
      </div>
    </section>
  );
}
