'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';

/** 마지막 화면. 영상과 같은 어두운 바탕에 고리 모양 선이 퍼지고, 공고 목록으로 보낸다. */
export function AboutOutro() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();

      media.add(MOTION_OK, () => {
        gsap.from('[data-outro-line]', {
          opacity: 0,
          y: 32,
          duration: 1,
          ease: 'power3.out',
          stagger: 0.12,
          scrollTrigger: { trigger: root.current, start: 'top 60%' },
        });
        gsap.fromTo(
          '[data-outro-ring]',
          { scale: 0.2, opacity: 0.7 },
          {
            scale: 3,
            opacity: 0,
            duration: 6,
            ease: 'none',
            repeat: -1,
            stagger: { each: 2, repeat: -1 },
            scrollTrigger: { trigger: root.current, toggleActions: 'play pause resume pause' },
          },
        );
      });

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      className="relative flex min-h-[80svh] flex-col items-center justify-center overflow-hidden bg-[#04060f] px-5 py-32 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(ellipse_60%_70%_at_50%_100%,rgba(74,118,255,0.75),rgba(74,118,255,0)_100%)]"
      />
      {[0, 1, 2].map((ring) => (
        <span
          key={ring}
          data-outro-ring
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -mt-60 -ml-60 h-120 w-120 rounded-full border border-blue-300 opacity-0"
        />
      ))}

      <img
        data-outro-line
        src="/icon.svg"
        alt=""
        width={96}
        height={96}
        className="relative h-24 w-24"
      />
      <h2
        data-outro-line
        className="relative mt-4 text-display-36 leading-tight font-bold tracking-tight text-white sm:text-display-60"
      >
        오늘 올라온 공고,
        <br />
        보러 오세요
      </h2>
      <div data-outro-line className="relative mt-10">
        <Link
          href="/"
          className="inline-block rounded-full bg-white px-8 py-4 text-base font-semibold text-blue-600 transition-colors hover:bg-blue-50"
        >
          공고 보러 가기
        </Link>
      </div>
      <p data-outro-line className="relative mt-16 text-sm text-white/60">
        렛츠커리어가 만들어요
      </p>
    </section>
  );
}
