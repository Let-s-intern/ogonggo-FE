import Link from 'next/link';

/** 위에서부터 차례로 나타난다. `@starting-style` 이라 자바스크립트를 기다리지 않아 깜빡이지 않는다. */
const ENTER =
  'motion-safe:transition motion-safe:duration-1000 motion-safe:ease-out motion-safe:starting:translate-y-12 motion-safe:starting:opacity-0';

/** 첫 화면. 약속 한 줄만 화면 가득 둔다. 내리면 다음 화면이 영상이다(`AboutFilm`). */
export function AboutHero() {
  return (
    <section className="relative flex h-svh flex-col items-center justify-center overflow-hidden bg-[#eaf0ff] px-5 pb-20 text-center">
      <img
        src="/icon.svg"
        alt="오늘의 공고"
        width={64}
        height={64}
        className="absolute top-3 left-5 h-14 w-14 sm:top-5 sm:left-8 sm:h-16 sm:w-16"
      />
      <h1 className="text-[clamp(2.5rem,min(10.5vw,17svh),9rem)] leading-[1.15] font-extrabold tracking-tighter break-keep text-gray-900">
        <span className={`block ${ENTER}`}>가고 싶은 회사,</span>
        <span className={`block text-blue-600 ${ENTER} motion-safe:delay-200`}>
          마감 놓치지 마세요
        </span>
      </h1>
      <div className={`${ENTER} motion-safe:delay-500`}>
        <p className="mt-6 text-lg text-balance break-keep text-gray-700 sm:mt-8 sm:text-2xl">
          공고를 스크랩하면 마감일이 내 달력에 표시돼요.
        </p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-full bg-blue-600 px-10 py-5 text-lg font-bold text-white transition-colors hover:bg-blue-700 sm:mt-10"
        >
          첫 공고 스크랩하기
        </Link>
      </div>
      <a
        href="#film"
        className="absolute bottom-5 flex flex-col items-center gap-1 p-2 text-base font-semibold text-gray-700 sm:bottom-7"
      >
        영상으로 보기
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-6 w-6 motion-safe:animate-bounce"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 9l7 7 7-7" />
        </svg>
      </a>
    </section>
  );
}
