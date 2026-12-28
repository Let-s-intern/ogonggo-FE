'use client';

import { type ReactNode, useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** 모두 나타난 뒤 한 번 톡 튀어 눈길을 끌 요소의 선택자. */
  nudge?: string;
  /** 구간이 양옆이 좁은 둥근 판에서 화면 가득 펼쳐지며 들어온다. 배경색이 있는 구간에 쓴다. */
  expand?: boolean;
}

/**
 * 스크롤로 들어올 때 안쪽의 `data-reveal` 요소를 순서대로 올려 보이는 구간. 안은 서버 컴포넌트 그대로 둘 수 있다.
 * 움직임을 줄이는 설정이면 아무것도 하지 않고 처음부터 다 보인다.
 */
export function ScrollReveal({ children, className, nudge, expand = false }: ScrollRevealProps) {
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

        if (expand) {
          gsap.fromTo(
            section,
            { clipPath: 'inset(0% 7% 0% 7% round 56px)' },
            {
              clipPath: 'inset(0% 0% 0% 0% round 0px)',
              ease: 'none',
              scrollTrigger: {
                trigger: section,
                start: 'top 95%',
                end: 'clamp(top 25%)',
                scrub: 0.4,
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
    <section ref={root} className={className}>
      {children}
    </section>
  );
}
