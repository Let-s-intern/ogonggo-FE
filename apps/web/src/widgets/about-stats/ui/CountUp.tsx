'use client';

import { useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';

const format = (value: number) => Math.round(value).toLocaleString('ko-KR');

/** 화면에 들어오면 0에서 올라가는 숫자. 서버가 그린 값은 최종 값이라 스크립트가 없어도 맞는 숫자가 보인다. */
export function CountUp({ value }: { value: number }) {
  const node = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();

      media.add(MOTION_OK, () => {
        const counter = { current: 0 };
        gsap.to(counter, {
          current: value,
          duration: 1.6,
          ease: 'power2.out',
          scrollTrigger: { trigger: node.current, start: 'top 85%' },
          onUpdate: () => {
            if (node.current) {
              node.current.textContent = format(counter.current);
            }
          },
        });
      });

      return () => media.revert();
    },
    { dependencies: [value] },
  );

  return <span ref={node}>{format(value)}</span>;
}
