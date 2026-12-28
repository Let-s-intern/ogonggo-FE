'use client';

import { useEffect, useRef, useState } from 'react';

const MOBILE = '(max-width: 639px)';

/**
 * 소개 영상(32초, 소리 없음). 휴대폰은 4:5, 그보다 넓으면 16:9 로 따로 만든 영상을 쓴다.
 *
 * 재생은 붙은 뒤에 시작한다. 움직임을 줄이는 설정이면 첫 장면에 멈춰 두고, 보고 싶으면 버튼으로 튼다. 자동으로
 * 5초 넘게 움직이는 것은 멈출 수 있어야 해서(WCAG 2.2.2) 버튼은 늘 있다.
 */
export function AboutFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const node = video.current;
    if (!node) {
      return;
    }
    const kind = window.matchMedia(MOBILE).matches ? '-mobile' : '';
    node.src = `/about/film${kind}.mp4`;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      /* 절전 모드 등에서 브라우저가 자동 재생을 막으면 거절된다. 첫 장면과 재생 버튼이 남으므로 그대로 둔다. */
      node.play().catch(() => {});
    }
  }, []);

  const toggle = () => {
    const node = video.current;
    if (!node) {
      return;
    }
    if (node.paused) {
      node.play().catch(() => {});
    } else {
      node.pause();
    }
  };

  return (
    <div className="relative mt-14 w-full sm:mt-20">
      <div
        aria-hidden="true"
        className="absolute -inset-1 rounded-3xl bg-gradient-to-br from-blue-300 via-blue-500 to-[#7fe3ff] opacity-70 blur-2xl"
      />
      <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-[#04060f] ring-1 ring-blue-200/50 sm:aspect-video">
        {/* 영상이 그려지기 전까지 보이는 첫 장면. `poster` 는 화면 폭에 따라 고를 수 없어 따로 깐다. */}
        <picture>
          <source media={MOBILE} srcSet="/about/film-poster-mobile.webp" />
          <img
            src="/about/film-poster.webp"
            alt=""
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
        <video
          ref={video}
          muted
          loop
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          aria-label="오공고 소개 영상. 인턴 공고만 골라 보고, 스크랩하고, 달력에서 마감일을 확인하는 화면이 나옵니다."
          className="absolute inset-0 h-full w-full object-cover"
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? '영상 멈추기' : '영상 재생하기'}
          className="absolute right-4 bottom-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="currentColor">
            <path d={playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5l11 7-11 7z'} />
          </svg>
        </button>
      </div>
    </div>
  );
}
