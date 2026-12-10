/**
 * 다른 탭의 `localStorage` 변경(`storage` 이벤트) 중 어느 것이 로그인 상태를 바꾸는지 가린다.
 *
 * 로그인 상태는 리프레시 토큰이 있는지로만 정해진다(`./authTokens.ts` 의 `isSignedIn`). 그 밖의 키는 걸러야
 * 한다 — PostHog 같은 서드파티가 `localStorage` 를 자주 다시 쓰는데, 키를 가리지 않으면 그때마다 반대편
 * 탭이 내 계정을 다시 불러오고, 그 응답이 다시 `localStorage` 쓰기를 불러 탭 사이 요청이 끝없이 반복됐다.
 *
 * `@/` 별칭을 import 하지 않는다. `node --test` 로 바로 돌리기 위해서다.
 */
export const REFRESH_TOKEN_KEY = 'ogonggo.web.refreshToken';

/** 로그인 변경으로 볼 `storage` 이벤트인가. 리프레시 토큰 키이거나, `localStorage.clear()` 처럼 키가 `null` 이면 참이다. */
export function isSignInStorageChange(key: string | null): boolean {
  return key === null || key === REFRESH_TOKEN_KEY;
}
