/**
 * 렛츠커리어 로그인 콜백 주소에 붙어 오는 토큰 쿼리. 이메일은 `token`·`refreshToken`, 소셜은 `result` 다
 * (`shared/api/letscareer.ts` 의 `parseLetsCareerRedirect`).
 */
const AUTH_PARAMS = ['token', 'refreshToken', 'result'] as const;

type EventProperties = Record<string, unknown>;

/** 주소에서 토큰 쿼리를 지운다. 주소가 아니거나 지울 것이 없으면 받은 값을 그대로 돌려준다. */
export function stripAuthParamsFromUrl(value: string): string {
  if (!AUTH_PARAMS.some((name) => value.includes(`${name}=`))) {
    return value;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  const found = AUTH_PARAMS.filter((name) => url.searchParams.has(name));
  if (found.length === 0) {
    return value;
  }
  for (const name of found) {
    url.searchParams.delete(name);
  }
  return url.toString();
}

function stripValues(properties: EventProperties | undefined): void {
  if (!properties) {
    return;
  }
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === 'string') {
      properties[key] = stripAuthParamsFromUrl(value);
    }
  }
}

/**
 * PostHog 로 나가는 이벤트의 주소 값에서 토큰 쿼리를 지운다(`posthog.ts` 의 `before_send`).
 *
 * PostHog 는 하이드레이션 전에 켜져 콜백 주소 그대로 첫 `$pageview` 를 남기고, 주소에서 토큰을 지우는
 * `history.replaceState` 는 그 뒤에 돈다(`LetsCareerCallbackPage.tsx`). 주소는 `$current_url` 말고도
 * `$session_entry_url`, `$set_once` 의 `$initial_current_url` 같은 여러 이름으로 실리므로, 이름을 고르지
 * 않고 이벤트 속성·`$set`·`$set_once` 의 문자열 값을 모두 본다.
 */
export function stripAuthParams<
  T extends { properties: EventProperties; $set?: EventProperties; $set_once?: EventProperties },
>(event: T): T {
  stripValues(event.properties);
  stripValues(event.$set);
  stripValues(event.$set_once);
  return event;
}
