'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { MOTION_OK, ScrollTrigger, gsap, useGSAP } from '@/shared/lib/gsap';

/** 세로로 긴 화면. 이때는 세로 영상을 쓴다. */
const PORTRAIT = '(max-aspect-ratio: 1/1)';
/** 영상이 끝나고 파란 화면을 읽을 시간. 지나면 다음 구간으로 내려간다. */
const END_HOLD_MS = 2800;

/**
 * 두 번째 화면. 소개 영상(14초, 소리 없음)이 화면을 가득 채운다. 바탕색이 영상과 같아 화면 비율이 달라도 빈 테두리가 보이지
 * 않는다. 화면이 이 구간에 오면 재생하고, 벗어나면 멈춘다.
 *
 * 영상이 끝나면 파란 화면이 덮으며 약속 한 줄과 버튼을 보여 주고, 잠시 뒤 다음 구간으로 저절로 내려간다. 그사이 사용자가
 * 스크롤하거나 버튼에 초점을 두었으면 내려가지 않는다.
 *
 * 첫 화면·이 화면·다음 구간 사이에서 스크롤을 놓으면 걸치지 않고 한쪽으로 붙는다.
 *
 * 움직임을 줄이는 설정이면 첫 장면에 멈춰 두고 저절로 내려가지도 않는다. 자동으로 5초 넘게 움직이는 것은 멈출 수 있어야
 * 해서(WCAG 2.2.2) 멈춤 버튼은 늘 있다.
 */
export function AboutFilm() {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const node = video.current;
    if (!node) {
      return;
    }
    node.src = `/about/film${window.matchMedia(PORTRAIT).matches ? '-mobile' : ''}.mp4`;
  }, []);

  useEffect(() => {
    if (!ended || !window.matchMedia(MOTION_OK).matches) {
      return;
    }
    const timer = setTimeout(() => {
      const section = root.current;
      if (
        section &&
        Math.abs(section.getBoundingClientRect().top) < 10 &&
        !section.contains(document.activeElement)
      ) {
        goNext();
      }
    }, END_HOLD_MS);
    return () => clearTimeout(timer);
  }, [ended]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        const section = root.current;
        const node = video.current;
        for (const trigger of [section?.previousElementSibling, section]) {
          ScrollTrigger.create({
            trigger,
            start: 'top top',
            end: 'bottom top',
            snap: {
              snapTo: 1,
              duration: { min: 0.3, max: 0.7 },
              delay: 0.05,
              ease: 'power2.inOut',
            },
          });
        }
        ScrollTrigger.create({
          trigger: section,
          start: 'top 40%',
          end: 'bottom 60%',
          onToggle: ({ isActive }) => {
            if (!node || node.ended) {
              return;
            }
            if (isActive) {
              /* 절전 모드 등에서 브라우저가 자동 재생을 막으면 거절된다. 첫 장면과 재생 버튼이 남으므로 그대로 둔다. */
              node.play().catch(() => {});
            } else {
              node.pause();
            }
          },
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );

  const goNext = () => {
    root.current?.nextElementSibling?.scrollIntoView({
      behavior: window.matchMedia(MOTION_OK).matches ? 'smooth' : 'auto',
    });
  };

  const play = () => {
    setEnded(false);
    video.current?.play().catch(() => {});
  };

  return (
    <section ref={root} id="film" className="relative h-svh overflow-hidden bg-[#eaf0ff]">
      <div inert={ended} className="relative h-full">
        {/* 영상이 그려지기 전까지 보이는 첫 장면. `poster` 는 화면에 따라 고를 수 없어 따로 깐다. */}
        <picture>
          <source media={PORTRAIT} srcSet="/about/film-poster-mobile.webp" />
          <img
            src="/about/film-poster.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-contain"
          />
        </picture>
        <video
          ref={video}
          muted
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setEnded(true)}
          aria-label="오공고 소개 영상. 어제 마감된 공고를 뒤늦게 발견한 뒤, 공고 세 개를 스크랩하자 마감일이 달력에 표시됩니다."
          className="absolute inset-0 h-full w-full bg-[#eaf0ff] object-contain"
        />
        <div className="absolute bottom-4 left-5 flex gap-2 sm:bottom-6 sm:left-8">
          <button
            type="button"
            onClick={playing ? () => video.current?.pause() : play}
            aria-label={playing ? '영상 멈추기' : '영상 재생하기'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-900/70 text-white transition-colors hover:bg-gray-900"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="currentColor">
              <path d={playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5l11 7-11 7z'} />
            </svg>
          </button>
          <button
            type="button"
            onClick={goNext}
            className="h-11 rounded-full bg-gray-900/70 px-5 text-base font-semibold text-white transition-colors hover:bg-gray-900"
          >
            건너뛰기
          </button>
        </div>
      </div>

      <div
        inert={!ended}
        className={`absolute inset-0 flex flex-col items-center justify-center bg-blue-600 px-5 text-center text-white transition-transform duration-700 ease-in-out motion-reduce:transition-none ${ended ? '' : 'translate-y-full'}`}
      >
        <p className="text-display-36 leading-tight font-bold tracking-tight break-keep sm:text-display-72">
          스크랩하면
          <br />내 마감 달력이 생겨요
        </p>
        <Link
          href="/"
          className="mt-10 rounded-full bg-white px-10 py-5 text-lg font-bold text-blue-600 transition-colors hover:bg-blue-50"
        >
          첫 공고 스크랩하기
        </Link>
        <button
          type="button"
          onClick={play}
          className="mt-6 p-2 text-base font-semibold underline underline-offset-4"
        >
          영상 다시 보기
        </button>
      </div>
    </section>
  );
}
