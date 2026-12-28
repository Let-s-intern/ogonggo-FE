'use client';

import { useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';
import { SHOWCASE_COMPANIES } from '../model/companies';

/**
 * 한 줄에 회사명을 두 벌 이어 붙인다. 한 벌이 정확히 화면 밖으로 나간 순간 처음으로 되돌리면
 * 끊긴 자리가 안 보인다 — `xPercent: -50`을 반복하는 이유다.
 */
function Row({ reverse, speed, muted }: { reverse: boolean; speed: number; muted?: boolean }) {
  const names = [...SHOWCASE_COMPANIES, ...SHOWCASE_COMPANIES];

  return (
    <div
      data-marquee-row
      data-marquee-reverse={reverse ? 'true' : 'false'}
      data-marquee-speed={speed}
      className={`flex w-max font-bold tracking-tight items-center gap-8 text-display-24 whitespace-nowrap sm:gap-12 sm:text-display-36 ${
        muted ? 'text-gray-300' : 'text-gray-800'
      }`}
    >
      {names.map((name, index) => (
        <span key={`${name}-${index}`} className="flex items-center gap-8 sm:gap-12">
          {name}
          {/* 이름 사이 구분점. 글자가 아니라 기호라 스크린 리더가 읽을 필요가 없다. */}
          <span aria-hidden="true" className="text-blue-500/40">
            ·
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * 공고가 올라와 있는 회사 이름이 양방향으로 흐르는 띠. 로고는 쓰지 않는다 — 회사마다 사용 허락을 확인하지 못했다.
 */
export function AboutMarquee() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();

      media.add(MOTION_OK, () => {
        const rows = gsap.utils.toArray<HTMLElement>('[data-marquee-row]');

        for (const row of rows) {
          const reverse = row.dataset.marqueeReverse === 'true';
          const speed = Number(row.dataset.marqueeSpeed) || 30;

          /* 반대 방향 줄은 절반만큼 왼쪽에서 시작해 오른쪽으로 흐른다 */
          gsap.set(row, { xPercent: reverse ? -50 : 0 });
          gsap.to(row, {
            xPercent: reverse ? 0 : -50,
            duration: speed,
            repeat: -1,
            ease: 'none',
          });
        }
      });

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section className="py-24 sm:py-32">
      <p className="px-6 text-center text-base text-gray-600">이런 회사 공고가 올라와 있어요</p>
      {/* 겹치는 그라디언트로 양 끝을 흐린다 — 띠가 화면 밖에서 잘리는 게 아니라 사라지게 */}
      <div ref={root} className="relative mt-10 overflow-hidden">
        <div className="flex flex-col gap-3">
          <Row reverse={false} speed={44} />
          <Row reverse={true} speed={56} muted />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-white to-white/0 sm:w-56"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-white to-white/0 sm:w-56"
        />
      </div>
    </section>
  );
}
