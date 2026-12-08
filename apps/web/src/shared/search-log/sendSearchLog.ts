import type { SearchLogBody } from './searchLogBody';
import { readSessionId } from './searchLogSession';

/**
 * 검색 기록 임시 수집(`.claude/tasks/todo/prd-search-log.md`)을 `/search-log`(`app/search-log/route.ts`)로 보낸다.
 *
 * `navigator.sendBeacon` 이라 페이지가 넘어가는 중에도 나가고 검색을 기다리게 하지 않는다. 본문은 text/plain JSON 이고
 * route 는 형식을 보지 않고 읽는다. 응답은 보지 않는다 — 보내지 못해도, 저장이 실패해도 화면은 그대로다.
 */
const ENDPOINT = '/search-log';

export function sendSearchLog(body: SearchLogBody): void {
  try {
    if (typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(ENDPOINT, JSON.stringify(body));
    }
  } catch {
    // 검색 기록은 빠져도 된다.
  }
}

/**
 * 검색 하나의 `search_id`. http 로 연 개발 서버처럼 보안 컨텍스트가 아니면 `randomUUID` 가 없어 `null` 이다 — 그때는 보내지
 * 않는다.
 */
export function newSearchId(): string | null {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : null;
}

/** 이 탭의 `session_id`(`sessionStorage`). 저장소나 `randomUUID` 를 못 쓰면 `null` 이다. */
export function getSearchSessionId(): string | null {
  try {
    return readSessionId(sessionStorage, () => {
      const id = newSearchId();
      if (!id) throw new Error('randomUUID unavailable');
      return id;
    });
  } catch {
    return null;
  }
}
