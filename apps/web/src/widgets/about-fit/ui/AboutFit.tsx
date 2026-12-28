'use client';

import { useRef, useState } from 'react';
import { MOTION_OK, ScrollTrigger, gsap, useGSAP } from '@/shared/lib/gsap';

/** 실제 공고 상세의 `자격 요건` 과 같은 모양이다. 내용은 특정 회사 공고가 아닌 예시다. */
const REQUIRED = [
  'SNS 채널을 직접 운영해 본 분',
  '콘텐츠 기획 의도를 글로 설명할 수 있는 분',
  '3개월 이상 근무할 수 있는 분',
];
const PREFERRED = ['콘텐츠 성과를 숫자로 분석해 본 분', '영상 편집 툴을 다뤄 본 분'];

/**
 * 공고 상세의 자격 요건 체크를 직접 해 보는 화면. 영상이 말한 마감 이야기를 되풀이하지 않고, 지원해도 될지 망설이는 순간을
 * 다룬다. 필수를 모두 채우면 이력서에 쓸 경험이 나온다.
 *
 * 화면에 도착하면 필수가 하나씩 저절로 체크되고, 위로 돌아가면 비워진다. 직접 누르면 저절로 체크되던 것은 멈춘다. 움직임을
 * 줄이는 설정이면 눌러야만 바뀐다.
 */
export function AboutFit() {
  const root = useRef<HTMLElement>(null);
  const auto = useRef<gsap.core.Timeline | null>(null);
  const [checked, setChecked] = useState<string[]>([]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from('[data-card]', {
          y: 160,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 90%', end: 'top top', scrub: 0.4 },
        });
        ScrollTrigger.create({
          trigger: root.current,
          start: 'top 10%',
          onEnter: () => {
            const timeline = gsap.timeline({ delay: 0.7 });
            REQUIRED.forEach((_, index) => {
              timeline.call(() => setChecked(REQUIRED.slice(0, index + 1)), [], index * 0.45);
            });
            auto.current = timeline;
          },
          onLeaveBack: () => {
            auto.current?.kill();
            setChecked([]);
          },
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );

  const toggle = (item: string) => {
    auto.current?.kill();
    setChecked((items) =>
      items.includes(item) ? items.filter((one) => one !== item) : [...items, item],
    );
  };

  const requiredCount = REQUIRED.filter((item) => checked.includes(item)).length;
  const preferredCount = PREFERRED.filter((item) => checked.includes(item)).length;
  const fits = requiredCount === REQUIRED.length;

  return (
    <section ref={root} data-hold="2.4" data-scrub="0.8" className="overflow-clip bg-gray-50">
      <div className="mx-auto grid max-w-6xl content-center items-center gap-6 px-5 py-16 sm:px-8 motion-safe:min-h-svh motion-safe:py-6 lg:grid-cols-2 lg:gap-16">
        <div className="text-center lg:text-left">
          <h2 className="text-display-30 leading-tight font-bold tracking-tight break-keep text-gray-900 sm:text-display-48 lg:text-display-60">
            나도 지원할 수
            <br />
            있을까?
          </h2>
          <p className="mt-3 text-base text-balance break-keep text-gray-700 sm:mt-6 sm:text-xl">
            공고의 자격 요건을 하나씩 체크해 보세요.
          </p>
        </div>

        <div
          data-card
          className="rounded-3xl bg-white p-4 shadow-[0_24px_60px_-20px_rgba(30,60,160,0.25)] sm:p-8"
        >
          <p className="text-sm font-semibold text-gray-600">예시 공고</p>
          <p className="mt-1 text-lg font-bold text-gray-900 sm:text-2xl">콘텐츠 마케터 인턴</p>
          <p
            aria-live="polite"
            className="mt-3 rounded-lg bg-blue-50 px-4 py-2.5 text-base font-bold text-blue-700 tabular-nums sm:mt-5"
          >
            필수 {requiredCount}/{REQUIRED.length} · 우대 {preferredCount}/{PREFERRED.length} 충족
          </p>

          {[
            { title: '자격 요건', items: REQUIRED },
            { title: '우대 사항', items: PREFERRED },
          ].map((group) => (
            <fieldset key={group.title} className="mt-3 sm:mt-5">
              <legend className="text-sm font-semibold text-gray-600">{group.title}</legend>
              {group.items.map((item) => (
                <label
                  key={item}
                  className="relative flex min-h-10 cursor-pointer items-center gap-3 text-base break-keep text-gray-900 sm:min-h-11 sm:text-lg"
                >
                  <input
                    type="checkbox"
                    checked={checked.includes(item)}
                    onChange={() => toggle(item)}
                    className="peer sr-only"
                  />
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border-2 border-gray-400 text-white transition-colors peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600">
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className={`h-4 w-4 transition-transform duration-300 ease-out motion-reduce:transition-none ${checked.includes(item) ? 'scale-100' : 'scale-0'}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 12.5l5.5 5.5L20 7" />
                    </svg>
                  </span>
                  {item}
                </label>
              ))}
            </fieldset>
          ))}

          {/* 자리는 미리 비워 두어 나타날 때 카드가 늘어나지 않는다. */}
          <div
            aria-hidden={!fits}
            className={`mt-3 rounded-2xl bg-blue-600 p-4 text-white transition duration-500 ease-out motion-reduce:transition-none sm:mt-5 sm:p-5 ${fits ? '' : 'translate-y-6 opacity-0'}`}
          >
            <p className="text-sm font-semibold">이력서에 이런 경험을 적어 보세요</p>
            <p className="mt-1 text-base font-bold break-keep sm:text-lg">
              동아리 SNS 계정을 맡아 기획부터 업로드까지 해 본 경험
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
