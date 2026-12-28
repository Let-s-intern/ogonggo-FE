'use client';

import { useRef, useState } from 'react';
import { MOTION_OK, ScrollTrigger, gsap, useGSAP } from '@/shared/lib/gsap';

/** 두 그림 모두 실제 공고 달력(2026년 12월)의 마지막 세 주다. 하나는 전체, 하나는 세 건만 스크랩한 상태다. */
const IMAGE_SIZE = { width: 1750, height: 1040 };

/** 그림 속 29·30·31일 칸의 자리. 그림 크기에 대한 비율이라 화면 폭이 달라도 맞는다. */
const DEADLINES = [
  { left: '15.4%', dday: 'D-1' },
  { left: '29%', dday: 'D-2' },
  { left: '42.6%', dday: 'D-3' },
];

/**
 * `스크랩 공고만` 을 직접 눌러 보는 달력. 공고로 가득 찬 달력에서 내가 고른 것만 남는 차이를 설명 대신 보여 준다.
 * 실제 달력의 체크박스는 로그인해야 나오므로 여기서는 그림 두 장을 바꿔 보여 준다.
 *
 * 구간이 화면보다 길고 안쪽이 붙어 있어(`sticky`), 스크롤하는 동안 달력은 멈춰 있고 가운데를 지나면 저절로 켜진다. 다시
 * 올리면 꺼진다. 버튼으로도 언제든 바꿀 수 있다. 움직임을 줄이는 설정이면 버튼으로만 바뀐다.
 *
 * 휴대폰에서는 로고가 보이도록 그림을 키우고 월~목만 남긴다(세 마감일이 모두 그 안에 있다).
 */
export function AboutCalendar() {
  const root = useRef<HTMLElement>(null);
  const [scrappedOnly, setScrappedOnly] = useState(false);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from('[data-calendar]', {
          y: 120,
          rotationX: 24,
          transformPerspective: 1600,
          transformOrigin: '50% 100%',
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 90%', end: 'top top', scrub: 0.4 },
        });
        ScrollTrigger.create({
          trigger: root.current,
          start: 'top top',
          end: 'bottom bottom',
          onUpdate: ({ progress, direction }) => {
            if (direction > 0 && progress > 0.3) {
              setScrappedOnly(true);
            } else if (direction < 0 && progress < 0.3) {
              setScrappedOnly(false);
            }
          },
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="motion-safe:h-[220svh]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-5 py-24 text-center sm:px-8 motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-safe:py-0">
        <h2 className="flex min-h-19 items-center text-display-30 leading-tight font-bold tracking-tight text-balance break-keep text-gray-900 sm:min-h-0 sm:text-display-48">
          {scrappedOnly
            ? '이번 주엔 세 곳만 챙기면 돼요'
            : '이 많은 마감일, 다\u00a0외울 순 없으니까'}
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={scrappedOnly}
          onClick={() => setScrappedOnly((on) => !on)}
          className={`mt-8 inline-flex items-center gap-4 rounded-full py-3.5 pr-7 pl-4 text-lg font-bold transition-colors ${scrappedOnly ? 'bg-blue-600 text-white' : 'bg-gray-900 text-white hover:bg-gray-800'}`}
        >
          <span
            aria-hidden="true"
            className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${scrappedOnly ? 'bg-white' : 'bg-white/30'}`}
          >
            <span
              className={`h-6 w-6 rounded-full shadow transition-transform ${scrappedOnly ? 'translate-x-6 bg-blue-600' : 'bg-white'}`}
            />
          </span>
          스크랩 공고만 보기
        </button>

        <div
          data-calendar
          /* 달력이 제목·버튼과 함께 한 화면에 들어오도록 화면 높이에 맞춰 폭을 줄인다. */
          className="mt-8 w-full overflow-hidden rounded-3xl border border-gray-200 bg-white p-2 shadow-[0_50px_100px_-40px_rgba(45,74,189,0.45)] sm:mt-10 sm:max-w-[calc((100svh-18rem)*1.6)] sm:p-6"
        >
          <div className="relative w-[170%] sm:w-full">
            <img
              src="/about/calendar-mine.webp"
              alt={scrappedOnly ? '29일, 30일, 31일에 스크랩한 공고만 남은 달력' : ''}
              {...IMAGE_SIZE}
              loading="lazy"
              className="h-auto w-full"
            />
            <img
              src="/about/calendar-all.webp"
              alt={scrappedOnly ? '' : '날짜마다 마감 공고가 가득한 달력'}
              {...IMAGE_SIZE}
              loading="lazy"
              className={`absolute inset-0 h-full w-full transition-[clip-path] duration-1000 ease-in-out motion-reduce:transition-none ${scrappedOnly ? '[clip-path:inset(100%_0_0_0)]' : '[clip-path:inset(0)]'}`}
            />
            {DEADLINES.map((deadline, index) => (
              <span
                key={deadline.dday}
                aria-hidden="true"
                style={{
                  left: deadline.left,
                  transitionDelay: `${scrappedOnly ? 850 + index * 180 : 0}ms`,
                }}
                className={`absolute top-[72.7%] flex h-[26.5%] w-[13.1%] items-end justify-center rounded-md border-2 border-blue-500 bg-blue-500/8 pb-1.5 transition duration-300 sm:rounded-2xl sm:pb-3 ${scrappedOnly ? '' : 'scale-90 opacity-0'}`}
              >
                <span className="rounded-full bg-blue-600 px-2 text-xs leading-5 font-bold text-white sm:px-4 sm:text-base sm:leading-8">
                  {deadline.dday}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
