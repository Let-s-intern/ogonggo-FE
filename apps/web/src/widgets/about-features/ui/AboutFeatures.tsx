'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { MOTION_OK, gsap, useGSAP } from '@/shared/lib/gsap';
import { FEATURES } from '../model/features';

/** 영상에 나온 기능을 실제 화면과 함께 하나씩 보여 준다. 화면이 누워 있다가 스크롤에 맞춰 일어선다. */
export function AboutFeatures() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();

      media.add(MOTION_OK, () => {
        for (const row of gsap.utils.toArray<HTMLElement>('[data-feature]')) {
          gsap.from(row.querySelectorAll('[data-feature-text] > *'), {
            opacity: 0,
            y: 28,
            duration: 0.8,
            stagger: 0.08,
            ease: 'power3.out',
            scrollTrigger: { trigger: row, start: 'top 75%' },
          });
          gsap.from(row.querySelectorAll('[data-feature-image]'), {
            y: 90,
            rotationX: 22,
            scale: 0.94,
            transformPerspective: 1400,
            stagger: 0.06,
            ease: 'none',
            scrollTrigger: { trigger: row, start: 'top 95%', end: 'top 30%', scrub: 0.6 },
          });
        }
      });

      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="px-5 py-10 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-28 sm:gap-44">
        {FEATURES.map((feature) => {
          const isScreen = feature.images[0]?.width === 1800;
          return (
            <div
              key={feature.label}
              data-feature
              className={
                isScreen
                  ? 'flex flex-col gap-10 sm:gap-14'
                  : 'grid items-center gap-10 lg:grid-cols-[2fr_3fr] lg:gap-16'
              }
            >
              <div data-feature-text className={isScreen ? 'text-center' : ''}>
                <p className="text-sm font-semibold text-blue-600">{feature.label}</p>
                <h2 className="mt-3 text-display-30 leading-tight font-bold tracking-tight text-balance break-keep text-gray-900 sm:text-display-48">
                  {feature.headline}
                </h2>
                <p
                  className={`mt-5 max-w-xl text-base leading-relaxed text-balance break-keep text-gray-600 sm:text-lg ${isScreen ? 'mx-auto' : ''}`}
                >
                  {feature.body}
                </p>
                <Link
                  href={feature.href}
                  className="mt-6 inline-block text-base font-semibold text-blue-600 underline-offset-4 hover:underline"
                >
                  {feature.linkLabel}
                </Link>
              </div>

              {isScreen ? (
                feature.images.map((image) => (
                  <img
                    key={image.src}
                    data-feature-image
                    {...image}
                    alt={`${feature.label} 화면`}
                    loading="lazy"
                    className="h-auto w-full rounded-2xl shadow-[0_40px_120px_-20px_rgba(74,118,255,0.45)] ring-1 ring-blue-100 sm:rounded-3xl"
                  />
                ))
              ) : (
                <div className="flex justify-center gap-3 rounded-3xl bg-gradient-to-br from-blue-50 to-blue-100 p-5 sm:gap-5 sm:p-10">
                  {feature.images.map((image, index) => (
                    <img
                      key={image.src}
                      data-feature-image
                      {...image}
                      alt={index === 0 ? `${feature.label} 목록 카드` : ''}
                      loading="lazy"
                      /* 좁은 화면에서 셋을 나란히 두면 글자가 뭉개져 하나는 숨긴다 */
                      className={`h-auto w-full max-w-72 min-w-0 flex-1 rounded-2xl bg-white p-2 shadow-xl shadow-blue-500/15 ${index === 2 ? 'hidden sm:block' : ''}`}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
