import Link from 'next/link';
import { AboutFilm } from './AboutFilm';

/** 첫 화면. 약속 한 줄과 할 일 하나, 그리고 그것이 실제로 되는 모습을 담은 영상. 바탕색은 영상의 바탕색과 같다.
 * 글은 `@starting-style` 로 위에서부터 차례로 나타난다. 자바스크립트를 기다리지 않아 깜빡이지 않는다. */
export function AboutHero() {
  return (
    <section className="bg-[#eaf0ff] px-5 pt-10 pb-10 sm:px-8 sm:pt-16 sm:pb-20">
      <div className="mx-auto flex max-w-7xl flex-col items-center text-center">
        <span className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="" width={48} height={48} className="h-12 w-12" />
          <span className="text-xl font-bold text-gray-900">오늘의 공고</span>
        </span>
        <h1 className="motion-safe:transition motion-safe:duration-700 motion-safe:ease-out motion-safe:starting:translate-y-8 motion-safe:starting:opacity-0 motion-safe:delay-100 mt-6 text-display-36 leading-tight font-bold tracking-tight text-gray-900 sm:text-display-72">
          가고 싶은 회사,
          <br />
          마감 놓치지 마세요
        </h1>
        <p className="motion-safe:transition motion-safe:duration-700 motion-safe:ease-out motion-safe:starting:translate-y-8 motion-safe:starting:opacity-0 motion-safe:delay-200 mt-5 text-base leading-relaxed text-balance break-keep text-gray-700 sm:text-xl">
          공고를 스크랩하면 마감일이 내 달력에 표시돼요.
        </p>
        <div className="motion-safe:transition motion-safe:duration-700 motion-safe:ease-out motion-safe:starting:translate-y-8 motion-safe:starting:opacity-0 motion-safe:delay-300">
          <Link
            href="/"
            className="mt-8 inline-block rounded-full bg-blue-500 px-10 py-5 text-lg font-bold text-white shadow-lg shadow-blue-500/30 transition-colors hover:bg-blue-600"
          >
            첫 공고 스크랩하기
          </Link>
        </div>
        <AboutFilm />
      </div>
    </section>
  );
}
