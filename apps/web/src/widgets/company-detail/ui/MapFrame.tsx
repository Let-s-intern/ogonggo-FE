'use client';

import { useState } from 'react';

/** 지도 위에서 페이지를 스크롤하다 지도가 확대·이동되지 않게, 한 번 눌러야 지도를 움직일 수 있게 한다. */
export function MapFrame({ src, title }: { src: string; title: string }) {
  const [active, setActive] = useState(false);
  return (
    <div
      className="relative h-64 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-gray-200 ring-inset md:h-[340px]"
      onMouseLeave={() => setActive(false)}
    >
      <iframe
        src={src}
        title={title}
        loading="lazy"
        className="block h-[calc(100%+30px)] w-full border-0 contrast-[0.96] saturate-[0.7]"
      />
      {active ? null : (
        <button
          type="button"
          className="group absolute inset-0 flex items-end justify-center pb-4"
          onClick={() => setActive(true)}
        >
          <span className="rounded-full bg-gray-900/70 px-3 py-1.5 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            눌러서 지도 움직이기
          </span>
        </button>
      )}
    </div>
  );
}
