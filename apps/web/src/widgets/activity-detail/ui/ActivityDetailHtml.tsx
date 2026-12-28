'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@ogonggo/ui';

/**
 * 링커리어 상세 본문 HTML 을 그리고, 불러오지 못한 이미지는 숨긴다.
 * 저장할 때 허용 태그·속성만 남겨(`features/activity-sync/lib/linkareer.ts`) 스크립트와 인라인 스타일은 없다.
 */
export function ActivityDetailHtml({ html, className }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) {
      return;
    }
    const hide = (img: HTMLImageElement) => {
      img.style.display = 'none';
    };
    for (const img of root.querySelectorAll('img')) {
      if (img.complete && img.naturalWidth === 0) {
        hide(img);
      }
    }
    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) {
        hide(event.target);
      }
    };
    root.addEventListener('error', onError, true);
    return () => root.removeEventListener('error', onError, true);
  }, [html]);

  return (
    <div
      ref={ref}
      className={cn(
        'break-words text-sm leading-relaxed text-gray-700',
        '[&_:is(p,ul,ol,table,h1,h2,h3,h4,h5,h6)]:my-3 [&>:first-child]:mt-0',
        '[&_:is(h1,h2,h3,h4,h5,h6)]:font-bold [&_:is(h1,h2,h3,h4,h5,h6)]:text-gray-900',
        '[&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_:is(h4,h5,h6)]:text-sm',
        '[&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)]:pl-5',
        '[&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg',
        '[&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:break-keep',
        '[&_:is(td,th)]:border [&_:is(td,th)]:border-gray-200 [&_:is(td,th)]:px-2 [&_:is(td,th)]:py-1',
        '[&_a]:text-blue-500 [&_a]:underline',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
