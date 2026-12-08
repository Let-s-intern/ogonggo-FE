'use client';

import { useEffect } from 'react';
import type { SearchScope } from './searchLogBody';
import { logSearchResult } from './sendSearchLog';

/**
 * 검색 결과 목록이 그려지면 결과 수, 목록 조회 시간, 정렬을 검색 기록에 보낸다. 목록(서버 컴포넌트)이 `fetchJobPage`,
 * `fetchBootcampPage` 앞뒤로 잰 값을 넘긴다. 이 탭의 마지막 검색과 scope, 검색어가 맞을 때 한 번만 나간다
 * (`logSearchResult`). 그리지는 않는다.
 */
export function SearchResultBeacon({
  scope,
  q,
  resultCount,
  latencyMs,
  sort,
}: {
  scope: SearchScope;
  q: string;
  resultCount: number;
  latencyMs: number;
  sort: string;
}) {
  useEffect(() => {
    logSearchResult({ scope, q, resultCount, latencyMs, sort });
  }, [scope, q, resultCount, latencyMs, sort]);

  return null;
}
