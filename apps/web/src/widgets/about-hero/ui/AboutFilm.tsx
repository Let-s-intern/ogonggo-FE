'use client';

import { useEffect, useRef } from 'react';
import { ScrollTrigger, useGSAP } from '@/shared/lib/gsap';

/** 세로로 긴 화면. 이때는 세로 영상을 쓴다. */
const PORTRAIT = '(max-aspect-ratio: 1/1)';
/** 구간을 이만큼 내려오면 영상이 끝난다. 나머지는 마지막 장면을 읽는 자리다. */
const FILM_END = 0.94;

/**
 * 두 번째 화면. 소개 영상(14초, 소리 없음)이 화면을 가득 채우고, 스크롤한 만큼 앞뒤로 움직인다. 구간이 화면보다 길고 안쪽이
 * 붙어 있어(`sticky`) 그동안 화면은 멈춰 있다.
 *
 * 바탕색이 영상과 같아 화면 비율이 달라도 빈 테두리가 보이지 않는다. 저절로 움직이는 것이 없어 멈춤 버튼은 두지 않는다.
 *
 * 영상은 아무 자리나 바로 그릴 수 있게 키프레임을 4장마다 넣어 뽑았다. 보통 영상으로 바꾸면 뚝뚝 끊긴다.
 */
export function AboutFilm() {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** 보여 줄 자리(0~1). */
  const wanted = useRef(0);

  /** 앞서 찾던 장면이 그려진 뒤에만 다음 자리를 찾는다. 몰아서 시키면 그려지지 않고 밀린다. */
  const seek = () => {
    const node = video.current;
    if (!node || node.seeking || !node.duration) {
      return;
    }
    const time = wanted.current * (node.duration - 0.05);
    if (Math.abs(node.currentTime - time) > 0.015) {
      node.currentTime = time;
    }
  };

  /** 찾은 장면을 직접 그린다. 멈춘 영상은 한 번에 멀리 건너뛰면 브라우저가 앞 장면을 그대로 보여 줄 때가 있다. */
  const draw = () => {
    const node = video.current;
    const target = canvas.current;
    if (node && target && node.videoWidth > 0) {
      if (target.width !== node.videoWidth) {
        target.width = node.videoWidth;
        target.height = node.videoHeight;
      }
      target.getContext('2d')?.drawImage(node, 0, 0);
    }
    seek();
  };

  useEffect(() => {
    const node = video.current;
    if (!node) {
      return;
    }
    node.src = `/about/film${window.matchMedia(PORTRAIT).matches ? '-mobile' : ''}.mp4`;
    /* 아이폰은 한 번 재생해야 장면을 그린다. 막히면 첫 장면 그림이 남는다. */
    node
      .play()
      .then(() => {
        node.pause();
        seek();
      })
      .catch(() => {});
  }, []);

  useGSAP(
    () => {
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: ({ progress }) => {
          wanted.current = Math.min(progress / FILM_END, 1);
          seek();
        },
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} data-scrub="4.5" className="h-[420svh]">
      <div className="sticky top-0 h-svh overflow-hidden bg-[#eaf0ff]">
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
          preload="auto"
          onLoadedData={draw}
          onSeeked={draw}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain"
        />
        <canvas
          ref={canvas}
          role="img"
          aria-label="오공고 소개 영상. 어제 마감된 공고를 뒤늦게 발견한 뒤, 공고 세 개를 스크랩하자 마감일이 달력에 표시됩니다."
          className="absolute inset-0 h-full w-full object-contain"
        />
      </div>
    </section>
  );
}
