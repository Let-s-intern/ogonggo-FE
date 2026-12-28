'use client';

import { type ReactNode, useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';

/** 화면이 이보다 낮으면 한 화면에 내용이 다 들어오지 않아 평소처럼 스크롤한다. */
const TALL_ENOUGH = '(min-height: 540px)';
const MOVE_SECONDS = 0.8;
/** 휠이 이만큼 조용하면 관성까지 끝난 것으로 본다. */
const WHEEL_IDLE_MS = 140;
/** 손가락을 이만큼 밀면 넘긴다. */
const SWIPE_PX = 24;

/**
 * 안의 구간을 한 번 스크롤에 한 화면씩 넘긴다. 세게 굴려도 관성으로 여러 화면이 지나가지 않는다. 마지막 구간을 지나면 평소
 * 스크롤로 돌아간다.
 *
 * 구간에 `data-hold="초"` 를 두면 처음 내려와 도착했을 때 그 시간만큼 다음으로 넘어가지 않는다. 움직임을 줄이는 설정이거나 화면이
 * 낮으면 아무것도 하지 않는다.
 */
export function StepScroll({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const container = root.current;
    if (!container) {
      return;
    }
    const media = gsap.matchMedia();

    media.add(`${MOTION_OK} and ${TALL_ENOUGH}`, () => {
      const sections = Array.from(container.children) as HTMLElement[];
      const held = new Set<HTMLElement>();
      let tween: gsap.core.Tween | null = null;
      let holdUntil = 0;
      let lastWheelAt = 0;
      let lastWheelSize = 0;
      let touch: { y: number; mine: boolean | null; done: boolean } | null = null;
      let lastY = window.scrollY;
      let settleTimer: ReturnType<typeof setTimeout> | undefined;

      /** 멈추는 자리. 구간마다 맨 위, 그리고 마지막 구간이 끝나는 곳. */
      const stops = () => {
        const tops = sections.map((section) => section.getBoundingClientRect().top);
        return [...tops, container.getBoundingClientRect().bottom].map((top) =>
          Math.round(top + window.scrollY),
        );
      };
      /** 이 방향으로 갈 때 넘겨 줄 자리. 없으면 평소 스크롤에 맡긴다. */
      const target = (direction: number) => {
        const y = window.scrollY;
        const all = stops();
        if (direction > 0) {
          return all.find((stop) => stop > y + 2);
        }
        return y > (all.at(-1) ?? 0) + 2 ? undefined : all.filter((stop) => stop < y - 2).at(-1);
      };
      const busy = () => tween !== null || Date.now() < holdUntil;

      const go = (to: number) => {
        const position = { y: window.scrollY };
        const down = to > position.y;
        tween = gsap.to(position, {
          y: to,
          duration: MOVE_SECONDS,
          ease: 'power2.inOut',
          onUpdate: () => window.scrollTo({ top: position.y, behavior: 'instant' }),
          onComplete: () => {
            tween = null;
            const section = sections[stops().indexOf(to)];
            if (down && section?.dataset.hold && !held.has(section)) {
              held.add(section);
              holdUntil = Date.now() + Number(section.dataset.hold) * 1000;
            }
          },
        });
      };

      const onWheel = (event: WheelEvent) => {
        /* ctrl 과 함께 오는 휠은 확대·축소다. */
        if (event.ctrlKey || event.deltaY === 0) {
          return;
        }
        const now = Date.now();
        const size = Math.abs(event.deltaY);
        /* 관성은 점점 작아진다. 쉬었다 오거나 갑자기 커지면 새로 굴린 것이다. */
        const fresh = now - lastWheelAt > WHEEL_IDLE_MS || size > lastWheelSize * 1.5 + 8;
        lastWheelAt = now;
        lastWheelSize = size;

        const to = target(event.deltaY);
        if (busy()) {
          event.preventDefault();
        } else if (to !== undefined) {
          event.preventDefault();
          if (fresh) {
            go(to);
          }
        } else if (!fresh && event.deltaY > 0 && window.scrollY <= (stops().at(-1) ?? 0) + 2) {
          /* 마지막 구간에서 막 빠져나온 관성. */
          event.preventDefault();
        }
      };

      const onTouchStart = (event: TouchEvent) => {
        touch =
          event.touches.length === 1
            ? { y: event.touches[0]?.clientY ?? 0, mine: null, done: false }
            : null;
      };
      const onTouchMove = (event: TouchEvent) => {
        if (!touch || event.touches.length !== 1) {
          return;
        }
        const moved = touch.y - (event.touches[0]?.clientY ?? 0);
        if (moved === 0) {
          return;
        }
        touch.mine ??= busy() || target(moved) !== undefined;
        if (!touch.mine) {
          return;
        }
        if (event.cancelable) {
          event.preventDefault();
        }
        const to = target(moved);
        if (!touch.done && !busy() && to !== undefined && Math.abs(moved) > SWIPE_PX) {
          touch.done = true;
          go(to);
        }
      };
      const onTouchEnd = () => {
        touch = null;
      };

      /* 키보드나 스크롤 막대, 아래에서 올라온 관성으로 두 화면 사이에 멈추면 가던 쪽으로 마저 넘긴다. */
      const onScroll = () => {
        const direction = window.scrollY - lastY;
        lastY = window.scrollY;
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
          const all = stops();
          const y = window.scrollY;
          const between = y < (all.at(-1) ?? 0) - 2 && !all.some((stop) => Math.abs(stop - y) <= 2);
          const to = target(direction);
          if (between && !tween && !touch && to !== undefined) {
            go(to);
          }
        }, 160);
      };

      const active = { passive: false } as const;
      window.addEventListener('wheel', onWheel, active);
      window.addEventListener('touchstart', onTouchStart, { passive: true });
      window.addEventListener('touchmove', onTouchMove, active);
      window.addEventListener('touchend', onTouchEnd);
      window.addEventListener('touchcancel', onTouchEnd);
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        tween?.kill();
        clearTimeout(settleTimer);
        window.removeEventListener('wheel', onWheel);
        window.removeEventListener('touchstart', onTouchStart);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
        window.removeEventListener('scroll', onScroll);
      };
    });

    return () => media.revert();
  });

  return <div ref={root}>{children}</div>;
}
