import { normalizeQuery, type SearchDevice, type SearchScope } from './searchLogBody';

/**
 * 검색 기록 임시 수집의 브라우저 쪽 상태. 탭 하나의 `session_id` 와, 검색 결과·클릭을 그 검색에 잇는 마지막 검색을
 * `sessionStorage` 에 둔다. 저장소는 부르는 쪽이 넘긴다(`./sendSearchLog.ts`) — 단위 테스트가 Node 에서 돈다.
 *
 * 저장소가 막혀 있으면(사생활 보호 모드 일부) 기억하지 않는다. 검색 기록은 빠져도 화면은 그대로다.
 */
export type SearchLogStorage = Pick<Storage, 'getItem' | 'setItem'>;

const SESSION_KEY = 'ogonggo.web.searchLog.session';
const lastSearchKey = (scope: SearchScope) => `ogonggo.web.searchLog.last.${scope}`;

/** 화면 너비가 이보다 좁으면 `mobile` 이다. Tailwind 의 `md` 와 같다. */
const DESKTOP_MIN_WIDTH = 768;

export function deviceOf(viewportWidth: number): SearchDevice {
  return viewportWidth < DESKTOP_MIN_WIDTH ? 'mobile' : 'desktop';
}

/**
 * `document.referrer` 를 `referrer_path` 로. 같은 사이트면 경로와 쿼리, 다른 사이트면 그 origin 만이다(남의 주소 쿼리는 싣지
 * 않는다). 없거나 읽을 수 없으면 `null` 이다. 클라이언트 이동은 `document.referrer` 를 바꾸지 않아, 이 탭에 문서를 처음 연 곳이다.
 */
export function referrerPath(referrer: string, origin: string): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return url.origin === origin ? `${url.pathname}${url.search}` : url.origin;
  } catch {
    return null;
  }
}

/** 이 탭의 `session_id`. 없으면 `newId` 로 만들어 둔다. 저장소를 못 쓰면 `null` 이다 — 매번 새로 만들면 세션이 아니다. */
export function readSessionId(storage: SearchLogStorage, newId: () => string): string | null {
  try {
    const saved = storage.getItem(SESSION_KEY);
    if (saved) return saved;
    const created = newId();
    storage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return null;
  }
}

/**
 * scope 마다 마지막 검색. 목록이 그려지면 같은 검색어일 때 결과를 한 번 보내고(`resultSent`), 그 뒤로도 지우지 않고
 * 그 목록의 카드 클릭을 이 `searchId` 에 잇는다. 다음 검색이 덮는다.
 */
export interface LastSearch {
  searchId: string;
  scope: SearchScope;
  q: string;
  /** `Date.now()`. 클릭의 `ms_since_search` 를 잰다. */
  createdAt: number;
  resultSent: boolean;
}

export function rememberSearch(storage: SearchLogStorage, search: LastSearch): void {
  try {
    storage.setItem(lastSearchKey(search.scope), JSON.stringify(search));
  } catch {
    // 저장소가 막혀 있으면 결과와 클릭을 잇지 못한다. 검색 행은 남는다.
  }
}

function isLastSearch(value: unknown): value is LastSearch {
  if (typeof value !== 'object' || value === null) return false;
  const search = value as Record<string, unknown>;
  return (
    typeof search.searchId === 'string' &&
    typeof search.scope === 'string' &&
    typeof search.q === 'string' &&
    typeof search.createdAt === 'number' &&
    typeof search.resultSent === 'boolean'
  );
}

/** 지금 목록(scope, 검색어)이 마지막 검색의 결과이면 그 검색. 검색어는 정규화해 견준다. */
export function readSearchFor(
  storage: SearchLogStorage,
  scope: SearchScope,
  q: string,
): LastSearch | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(lastSearchKey(scope)) ?? 'null');
    return isLastSearch(parsed) &&
      parsed.scope === scope &&
      normalizeQuery(parsed.q) === normalizeQuery(q)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/**
 * 결과를 보낼 검색. 아직 결과를 보내지 않은 마지막 검색이 지금 목록과 맞을 때만 돌려주고, 보낸 것으로 바로 적는다.
 * 같은 목록이 다시 그려지거나 2쪽으로 넘어가도 두 번 보내지 않는다.
 */
export function takeSearchForResult(
  storage: SearchLogStorage,
  scope: SearchScope,
  q: string,
): LastSearch | null {
  const search = readSearchFor(storage, scope, q);
  if (!search || search.resultSent) return null;
  rememberSearch(storage, { ...search, resultSent: true });
  return search;
}
