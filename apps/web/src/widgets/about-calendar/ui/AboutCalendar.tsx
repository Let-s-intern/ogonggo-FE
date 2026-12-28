'use client';

import { useState } from 'react';

/** 두 그림 모두 실제 공고 달력(2026년 12월)을 같은 자리에서 찍은 것이다. 하나는 전체, 하나는 세 건만 스크랩한 상태다. */
const IMAGE_SIZE = { width: 1750, height: 1680 };

/**
 * `스크랩 공고만` 을 직접 눌러 보는 달력. 공고로 가득 찬 달력에서 내가 고른 것만 남는 차이를 설명 대신 보여 준다.
 * 실제 달력의 체크박스는 로그인해야 나오므로 여기서는 그림 두 장을 바꿔 보여 준다.
 */
export function AboutCalendar() {
  const [scrappedOnly, setScrappedOnly] = useState(false);

  return (
    <section className="px-5 py-24 sm:px-8 sm:py-36">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[2fr_3fr] lg:gap-16">
        <div>
          <h2 className="text-display-30 leading-tight font-bold tracking-tight text-balance break-keep text-gray-900 sm:text-display-48">
            이 많은 공고 중에 내 것만 남겨요
          </h2>
          <p className="mt-5 text-base leading-relaxed text-balance break-keep text-gray-600 sm:text-lg">
            달력에서 &lsquo;스크랩 공고만&rsquo;을 켜면 내가 고른 공고의 마감일만 보여요. 직접
            눌러보세요.
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={scrappedOnly}
            onClick={() => setScrappedOnly((on) => !on)}
            className="mt-8 inline-flex items-center gap-4 rounded-full bg-white py-3.5 pr-6 pl-4 text-lg font-semibold text-gray-900 shadow-lg ring-1 shadow-blue-500/15 ring-blue-200 transition-colors hover:bg-blue-50"
          >
            <span
              aria-hidden="true"
              className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${scrappedOnly ? 'bg-blue-500' : 'bg-gray-300'}`}
            >
              <span
                className={`h-6 w-6 rounded-full bg-white shadow transition-transform ${scrappedOnly ? 'translate-x-6' : ''}`}
              />
            </span>
            스크랩 공고만
          </button>
          <p aria-live="polite" className="mt-5 min-h-7 text-base font-semibold text-blue-600">
            {scrappedOnly ? '이번 주에는 29일, 30일, 31일 세 곳만 챙기면 돼요.' : ''}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl shadow-[0_40px_90px_-30px_rgba(45,74,189,0.4)] ring-1 ring-blue-100 sm:rounded-3xl">
          <img
            src="/about/calendar-mine.webp"
            alt={scrappedOnly ? '스크랩한 공고 세 건만 남은 달력' : ''}
            {...IMAGE_SIZE}
            loading="lazy"
            className="h-auto w-full"
          />
          <img
            src="/about/calendar-all.webp"
            alt={scrappedOnly ? '' : '날짜마다 마감 공고가 가득한 달력'}
            {...IMAGE_SIZE}
            loading="lazy"
            className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${scrappedOnly ? 'opacity-0' : ''}`}
          />
        </div>
      </div>
    </section>
  );
}
