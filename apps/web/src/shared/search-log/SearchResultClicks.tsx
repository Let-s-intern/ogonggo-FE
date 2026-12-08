'use client';

import type { MouseEvent, ReactNode } from 'react';
import type { SearchScope } from './searchLogBody';
import { logSearchClick } from './sendSearchLog';

/**
 * 검색 결과 목록의 카드 클릭을 검색 기록에 보낸다. 카드 컴포넌트를 고치지 않고 목록을 감싸 클릭을 한곳에서 받는다 — 카드의
 * 자리는 `<li>` 의 `data-search-target`(id), `data-search-position`(목록에서 몇 번째, 1부터)이다.
 *
 * 카드 안의 같은 사이트 링크(`/` 로 시작하는 `href`, 상세)를 누른 것만 센다. 북마크 버튼과 어드민의 카드뉴스 링크는 세지 않는다.
 * `display: contents` 라 목록 배치는 그대로다. 검색어가 없는 목록(`q` 없음)은 감싸지 않는다.
 */
export function SearchResultClicks({
  scope,
  q,
  targetType,
  page,
  children,
}: {
  scope: SearchScope;
  q: string | undefined;
  targetType: 'job' | 'bootcamp';
  page: number;
  children: ReactNode;
}) {
  if (!q) return children;

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (!link?.getAttribute('href')?.startsWith('/')) return;
    const item = link.closest<HTMLElement>('[data-search-target]');
    if (!item) return;
    logSearchClick({
      scope,
      q,
      targetType,
      targetId: Number(item.dataset.searchTarget),
      position: Number(item.dataset.searchPosition),
      page,
    });
  };

  return (
    <div className="contents" onClick={onClick}>
      {children}
    </div>
  );
}
