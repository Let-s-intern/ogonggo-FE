'use client';

import { type ReactNode, useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** 모두 나타난 뒤 한 번 톡 튀어 눈길을 끌 요소의 선택자. */
  nudge?: string;
  /** 앞 구간은 제자리에 멈춰 있고 이 구간이 아래에서 올라와 덮는다. 배경색이 있는 구간에 쓴다. */
  cover?: boolean;
  /** `StepScroll` 안에서 화면보다 길 때 끝까지 지나는 가장 짧은 시간(초). */
  scrubSeconds?: number;
}

/**
 * 스크롤로 들어올 때 안쪽의 `data-reveal` 요소를 순서대로 올려 보이는 구간. 안은 서버 컴포넌트 그대로 둘 수 있다.
 * 움직임을 줄이는 설정이면 아무것도 하지 않고 처음부터 다 보인다.
 */
export function ScrollReveal({
  children,
  className,
  nudge,
  cover = false,
  scrubSeconds,
}: ScrollRevealProps) {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const section = root.current;
      if (!section) {
        return;
      }
      const media = gsap.matchMedia();

      media.add(MOTION_OK, () => {
        gsap.from(section.querySelectorAll('[data-reveal]'), {
          opacity: 0,
          y: 70,
          duration: 0.8,
          ease: 'power3.out',
          stagger: 0.09,
          scrollTrigger: { trigger: section, start: 'clamp(top 65%)' },
          onComplete: () => {
            /* 북마크처럼 로그인 상태를 읽은 뒤에야 그려지는 것도 있어 이때 찾는다. */
            const targets = nudge ? section.querySelectorAll(nudge) : [];
            if (targets.length > 0) {
              gsap.to(targets, {
                keyframes: { scale: [1, 1.2, 0.95, 1] },
                duration: 0.6,
                ease: 'power1.inOut',
                stagger: 0.12,
                clearProps: 'transform',
              });
            }
          },
        });

        const covered = cover ? section.previousElementSibling?.firstElementChild : null;
        if (covered) {
          /* 구간 자체를 움직이면 스크롤 위치를 재는 쪽이 틀어져 안쪽만 옮긴다. */
          gsap.fromTo(
            covered,
            { y: 0 },
            {
              y: () => window.innerHeight,
              ease: 'none',
              scrollTrigger: {
                trigger: section,
                start: 'top bottom',
                end: 'top top',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }
      });

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} data-scrub={scrubSeconds} className={className}>
      {children}
    </section>
  );
}
