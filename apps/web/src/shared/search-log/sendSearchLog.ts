import { isSignedIn } from '@/shared/api/authTokens';
import { readMyAccount } from '@/shared/api/useMyAccount';
import type { SearchLogBody, SearchLogUser, SearchScope, SearchTrigger } from './searchLogBody';
import {
  deviceOf,
  readSearchFor,
  readSessionId,
  referrerPath,
  rememberSearch,
  takeSearchForResult,
} from './searchLogSession';
import { toSearchLogUser } from './searchLogUser';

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

/** 회원 정보를 이만큼만 기다린다. 넘으면 회원 없이 검색을 보낸다. */
const ACCOUNT_WAIT_MS = 2000;

/** 로그인했으면 회원 정보. 로그인하지 않았으면 부르지 않는다. 실패하거나 늦으면 `null` 이다. */
function readSignedInUser(): Promise<SearchLogUser | null> {
  if (!isSignedIn()) return Promise.resolve(null);
  const user = readMyAccount().then(
    (account) => (account ? toSearchLogUser(account) : null),
    () => null,
  );
  const late = new Promise<null>((resolve) =>
    window.setTimeout(() => resolve(null), ACCOUNT_WAIT_MS),
  );
  return Promise.race([user, late]);
}

/**
 * 마지막 검색 본문을 보낸 뒤 풀린다. 결과(`type: "result"`)는 이것을 기다려 보낸다 — 회원 정보를 읽는 동안 결과가 먼저 가면
 * 갱신할 `search` 행이 아직 없다.
 */
let searchSent: Promise<void> = Promise.resolve();

/** 칩 필터 가운데 고른 것만. 하나도 없으면 `null` 이다. */
function pickedFilters(filters: Record<string, readonly string[]>) {
  const picked = Object.entries(filters).filter(([, values]) => values.length > 0);
  return picked.length > 0 ? Object.fromEntries(picked) : null;
}

/**
 * 검색 1회(`SearchCommand` 의 `finish()`). `search_id` 를 만들어 이 탭의 마지막 검색으로 두고(`rememberSearch`), 목록이
 * 그려지면 결과와 클릭이 그것에 이어진다. 검색어가 없는 검색(필터만, 다 비우기)은 부르지 않는다.
 */
export function logSearch({
  scope,
  trigger,
  q,
  filters,
  entry,
}: {
  scope: SearchScope;
  trigger: SearchTrigger;
  q: string;
  filters: Record<string, readonly string[]>;
  entry: string;
}): void {
  try {
    const searchId = newSearchId();
    if (!searchId) return;
    rememberSearch(sessionStorage, {
      searchId,
      scope,
      q,
      createdAt: Date.now(),
      resultSent: false,
    });
    const body = {
      type: 'search',
      search_id: searchId,
      session_id: getSearchSessionId(),
      scope,
      trigger,
      q,
      filters: pickedFilters(filters),
      entry: entry || null,
      page_path: `${location.pathname}${location.search}`,
      referrer_path: referrerPath(document.referrer, location.origin),
      device: deviceOf(window.innerWidth),
      viewport_width: window.innerWidth,
    } as const;
    searchSent = readSignedInUser().then((user) => sendSearchLog({ ...body, user }));
  } catch {
    // 검색 기록은 빠져도 된다.
  }
}

/**
 * 검색 창의 자동완성 항목을 눌러 상세로 바로 간 것. 검색을 실행하지 않았으므로 `search` 행 없이 그 자리에서 만든
 * `search_id` 로 클릭만 남긴다. `position` 은 자동완성 항목 가운데 몇 번째인지다.
 */
export function logSuggestItemClick(targetId: number, position: number): void {
  const searchId = newSearchId();
  if (!searchId) return;
  sendSearchLog({
    type: 'click',
    search_id: searchId,
    target_type: 'suggest_item',
    target_id: targetId,
    position,
  });
}

/**
 * 검색 결과(`SearchResultBeacon`). 지금 목록이 이 탭의 마지막 검색(scope, 검색어)이고 아직 결과를 보내지 않았을 때만 한 번
 * 보낸다. 주소를 직접 쳐서 연 검색 목록, 다시 그려진 목록, 2쪽은 보내지 않는다.
 */
export function logSearchResult({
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
}): void {
  try {
    const search = takeSearchForResult(sessionStorage, scope, q);
    if (!search) return;
    void searchSent.then(() =>
      sendSearchLog({
        type: 'result',
        search_id: search.searchId,
        result_count: resultCount,
        latency_ms: latencyMs,
        sort,
      }),
    );
  } catch {
    // 검색 기록은 빠져도 된다.
  }
}

/** 검색 결과 목록의 카드 클릭(`SearchResultClicks`). 지금 목록이 이 탭의 마지막 검색일 때만 그 `search_id` 로 보낸다. */
export function logSearchClick({
  scope,
  q,
  targetType,
  targetId,
  position,
  page,
}: {
  scope: SearchScope;
  q: string;
  targetType: 'job' | 'bootcamp';
  targetId: number;
  position: number;
  page: number;
}): void {
  try {
    const search = readSearchFor(sessionStorage, scope, q);
    if (!search) return;
    sendSearchLog({
      type: 'click',
      search_id: search.searchId,
      target_type: targetType,
      target_id: targetId,
      position,
      page,
      ms_since_search: Date.now() - search.createdAt,
    });
  } catch {
    // 검색 기록은 빠져도 된다.
  }
}
