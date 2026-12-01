import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cardImpressionEvent,
  AD_ENTRY_KEY,
  FLUSH_DELAY_MS,
  createContentEventQueue,
  createImpressionRegistry,
  RETRY_DELAY_MS,
  detailSource,
  isRetryableFailure,
  landingSource,
  readVisitorId,
  rememberAdEntry,
  sendWithOneRetry,
  staysInThisTab,
  takeAdEntry,
  tracksScroll,
  type ContentEvent,
  type ContentEventsRequest,
} from './contentEventQueue';

const view = (targetId: number): ContentEvent => ({
  type: 'VIEW',
  targetType: 'JOB',
  targetId,
  exposureId: null,
  source: 'LIST',
});

function setup({ beaconAccepts = true, postStarts = true } = {}) {
  const posted: ContentEventsRequest[] = [];
  const beacons: string[] = [];
  const timers: { callback: () => void; ms: number; cleared: boolean }[] = [];
  const queue = createContentEventQueue({
    getVisitorId: () => 'visitor-1',
    transport: {
      post: (request) => {
        posted.push(request);
        return postStarts;
      },
      beacon: (body) => {
        beacons.push(body);
        return beaconAccepts;
      },
    },
    setTimer: (callback, ms) => {
      const timer = { callback, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      (timer as { cleared: boolean }).cleared = true;
    },
  });
  const fire = () => {
    for (const timer of timers.filter((t) => !t.cleared)) {
      timer.cleared = true;
      timer.callback();
    }
  };
  return { queue, posted, beacons, timers, fire };
}

test('2초 뒤에 모인 것을 한 요청으로 보낸다', () => {
  const { queue, posted, timers, fire } = setup();
  queue.push(view(1));
  queue.push(view(2));
  assert.equal(posted.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0]?.ms, FLUSH_DELAY_MS);
  fire();
  assert.deepEqual(posted, [{ visitorId: 'visitor-1', events: [view(1), view(2)] }]);
});

test('취준고민·모집글 상세의 VIEW 도 한 건으로 한 번 나간다', () => {
  const { queue, posted, fire } = setup();
  const concern: ContentEvent = { ...view(7), targetType: 'CONCERN' };
  const post: ContentEvent = { ...view(8), targetType: 'RECRUITMENT_POST' };
  queue.push(concern);
  queue.push(post);
  fire();
  assert.deepEqual(posted, [{ visitorId: 'visitor-1', events: [concern, post] }]);
  fire();
  assert.equal(posted.length, 1);
});

test('SCROLL 은 공고·부트캠프 상세에서만 잰다', () => {
  assert.equal(tracksScroll('JOB'), true);
  assert.equal(tracksScroll('BOOTCAMP'), true);
  assert.equal(tracksScroll('CONCERN'), false);
  assert.equal(tracksScroll('RECRUITMENT_POST'), false);
});

test('10건이 차면 기다리지 않고 보내고 타이머를 지운다', () => {
  const { queue, posted, timers } = setup();
  for (let id = 1; id <= 10; id += 1) {
    queue.push(view(id));
  }
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.events.length, 10);
  assert.equal(timers[0]?.cleared, true);
});

test('떠날 때는 남은 것을 토큰 실은 post 한 번으로 보내고 비콘은 쓰지 않는다', () => {
  const { queue, posted, beacons } = setup();
  for (let id = 1; id <= 9; id += 1) {
    queue.push(view(id));
  }
  queue.flushOnLeave();
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.visitorId, 'visitor-1');
  assert.equal(posted[0]?.events.length, 9);
  assert.equal(beacons.length, 0);
});

test('post 를 못 시작할 때만 비콘으로 보낸다', () => {
  const { queue, posted, beacons } = setup({ postStarts: false });
  queue.push(view(1));
  queue.flushOnLeave();
  assert.equal(posted.length, 1);
  assert.equal(beacons.length, 1);
  const body = JSON.parse(beacons[0] ?? '') as ContentEventsRequest;
  assert.deepEqual(body, { visitorId: 'visitor-1', events: [view(1)] });
});

test('빈 큐는 아무것도 보내지 않는다', () => {
  const { queue, posted, beacons } = setup();
  queue.flush();
  queue.flushOnLeave();
  assert.equal(posted.length, 0);
  assert.equal(beacons.length, 0);
});

test('보낸 뒤 다시 쌓이면 새 타이머가 걸린다', () => {
  const { queue, posted, timers, fire } = setup();
  queue.push(view(1));
  fire();
  queue.push(view(2));
  assert.equal(timers.length, 2);
  fire();
  assert.equal(posted.length, 2);
});

test('방문자 id 쿠키를 읽고, 모양이 틀리면 버린다', () => {
  assert.equal(
    readVisitorId('a=1; ogg_vid=5f0c2e9e-1b7a-4c1e-9a43-0d2f3b6c7a11; b=2'),
    '5f0c2e9e-1b7a-4c1e-9a43-0d2f3b6c7a11',
  );
  assert.equal(readVisitorId('a=1'), null);
  assert.equal(readVisitorId('ogg_vid=<script>'), null);
  assert.equal(readVisitorId(`ogg_vid=${'a'.repeat(37)}`), null);
});

test('사이트 밖에서 바로 연 상세의 유입 경로', () => {
  const origin = 'https://www.ogonggo.co.kr';
  assert.equal(landingSource('', origin), 'DIRECT');
  assert.equal(landingSource('https://www.google.com/', origin), 'SEARCH');
  assert.equal(landingSource('https://search.naver.com/search.naver?q=x', origin), 'SEARCH');
  assert.equal(landingSource('https://www.instagram.com/', origin), 'EXTERNAL');
  assert.equal(landingSource('https://blog.naver.com/someone/1', origin), 'EXTERNAL');
  assert.equal(landingSource('https://m.blog.naver.com/someone/1', origin), 'EXTERNAL');
  assert.equal(landingSource('https://cafe.naver.com/club', origin), 'EXTERNAL');
  assert.equal(landingSource('https://m.search.naver.com/search.naver?q=x', origin), 'SEARCH');
  assert.equal(landingSource('https://www.ogonggo.co.kr/jobs', origin), 'OTHER');
});

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

test('광고로 들어온 상세는 1분 안에 같은 대상이면 노출 id 를 한 번 읽는다', () => {
  const storage = memoryStorage();
  const entry = {
    targetType: 'JOB',
    targetId: 7,
    exposureId: 31,
    source: 'AD_CARD',
    at: 1000,
  } as const;
  rememberAdEntry(storage, entry);
  assert.deepEqual(takeAdEntry(storage, 'JOB', 7, 1000 + 60_000), entry);
  assert.equal(storage.map.has(AD_ENTRY_KEY), false);
  assert.equal(takeAdEntry(storage, 'JOB', 7, 2000), null);
});

test('대상이 다르거나 1분이 지나면 광고 몫이 아니다', () => {
  const storage = memoryStorage();
  const entry = {
    targetType: 'JOB',
    targetId: 7,
    exposureId: 31,
    source: 'BANNER',
    at: 1000,
  } as const;
  rememberAdEntry(storage, entry);
  assert.equal(takeAdEntry(storage, 'BOOTCAMP', 7, 1000), null);
  rememberAdEntry(storage, entry);
  assert.equal(takeAdEntry(storage, 'JOB', 8, 1000), null);
  rememberAdEntry(storage, entry);
  assert.equal(takeAdEntry(storage, 'JOB', 7, 1001 + 60_000), null);
});

const click = (overrides: Partial<Parameters<typeof staysInThisTab>[0]> = {}) => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
});

test('수정키 없는 왼쪽 클릭만 이 탭이 상세로 옮겨 간다', () => {
  assert.equal(staysInThisTab(click()), true);
  assert.equal(staysInThisTab(click(), '_self'), true);
  assert.equal(staysInThisTab(click({ metaKey: true })), false);
  assert.equal(staysInThisTab(click({ ctrlKey: true })), false);
  assert.equal(staysInThisTab(click({ shiftKey: true })), false);
  assert.equal(staysInThisTab(click({ altKey: true })), false);
  assert.equal(staysInThisTab(click({ button: 1 })), false);
});

test('링크가 새 탭이면 이 탭은 그대로다', () => {
  assert.equal(staysInThisTab(click(), '_blank'), false);
});

const landing = {
  firstJudgement: true,
  navigation: { name: 'https://www.ogonggo.co.kr/jobs/1', type: 'navigate' },
  pathname: '/jobs/1',
  referrer: 'https://www.google.com/',
  ownOrigin: 'https://www.ogonggo.co.kr',
};

test('처음 들어온 그 상세는 이전 페이지 주소로 가른다', () => {
  assert.equal(detailSource(landing), 'SEARCH');
  assert.equal(detailSource({ ...landing, referrer: 'https://blog.naver.com/a/1' }), 'EXTERNAL');
  assert.equal(detailSource({ ...landing, referrer: '' }), 'DIRECT');
});

test('착지를 소비한 뒤에는 같은 주소를 다시 열어도 목록에서 온 것이다', () => {
  assert.equal(detailSource({ ...landing, firstJudgement: false }), 'LIST');
});

test('처음 들어온 페이지가 아닌 상세는 목록에서 온 것이다', () => {
  assert.equal(detailSource({ ...landing, pathname: '/jobs/2' }), 'LIST');
  assert.equal(detailSource({ ...landing, navigation: undefined }), 'LIST');
});

test('새로 고침이나 뒤로 가기로 다시 열린 문서는 처음 referrer 를 쓰지 않는다', () => {
  assert.equal(
    detailSource({ ...landing, navigation: { ...landing.navigation, type: 'reload' } }),
    'OTHER',
  );
  assert.equal(
    detailSource({ ...landing, navigation: { ...landing.navigation, type: 'back_forward' } }),
    'OTHER',
  );
});

const impression = (exposureId: number, targetId: number | null = null): ContentEvent => ({
  type: 'IMPRESSION',
  targetType: targetId === null ? null : 'JOB',
  targetId,
  exposureId,
  source: targetId === null ? 'BANNER' : 'AD_CARD',
});

test('같은 페이지 조회 안에서는 노출 id 마다 한 번만 센다', () => {
  const registry = createImpressionRegistry();
  assert.equal(registry.claim(impression(1)), true);
  assert.equal(registry.claim(impression(1)), false);
  assert.equal(registry.claim(impression(2)), true);
  assert.equal(registry.claim(impression(31, 7)), true);
  assert.equal(registry.claim(impression(31, 7)), false);
});

test('같은 노출 id 라도 대상이 다르면 다른 노출이다', () => {
  const registry = createImpressionRegistry();
  assert.equal(registry.claim(impression(31, 7)), true);
  assert.equal(registry.claim(impression(31, 8)), true);
});

const cardImpression = (
  targetId: number,
  source: 'LIST' | 'SEARCH' | 'OTHER' = 'LIST',
  targetType: 'JOB' | 'BOOTCAMP' = 'JOB',
): ContentEvent => ({
  type: 'CARD_IMPRESSION',
  targetType,
  targetId,
  exposureId: null,
  source,
});

test('일반 카드 노출은 같은 페이지 조회에서 (유입 경로, 대상) 마다 한 번만 센다', () => {
  const registry = createImpressionRegistry();
  assert.equal(registry.claim(cardImpression(1)), true);
  assert.equal(registry.claim(cardImpression(1)), false);
  // 다른 대상은 다른 노출이다. 같은 번호라도 채용공고와 부트캠프는 다르다.
  assert.equal(registry.claim(cardImpression(2)), true);
  assert.equal(registry.claim(cardImpression(1, 'LIST', 'BOOTCAMP')), true);
  // 같은 공고라도 유입 경로가 다르면 다른 노출이다(목록과 홈 인기 공고에서 각각 본다).
  assert.equal(registry.claim(cardImpression(1, 'OTHER')), true);
  assert.equal(registry.claim(cardImpression(1, 'SEARCH')), true);
  assert.equal(registry.claim(cardImpression(1, 'OTHER')), false);
});

test('같은 공고의 광고 노출과 일반 카드 노출은 서로를 가리지 않는다', () => {
  const registry = createImpressionRegistry();
  assert.equal(registry.claim(impression(31, 7)), true);
  assert.equal(registry.claim(cardImpression(7)), true);
  assert.equal(registry.claim(cardImpression(7)), false);
  assert.equal(registry.claim(impression(31, 7)), false);
});

test('일반 카드 노출 이벤트는 채용공고와 부트캠프만, 광고 노출 id 없이 만든다', () => {
  assert.deepEqual(
    cardImpressionEvent({ targetType: 'JOB', targetId: 5, source: 'LIST', isAd: false }),
    cardImpression(5, 'LIST'),
  );
  assert.deepEqual(
    cardImpressionEvent({ targetType: 'BOOTCAMP', targetId: 9, source: 'SEARCH', isAd: false }),
    cardImpression(9, 'SEARCH', 'BOOTCAMP'),
  );
  assert.equal(
    cardImpressionEvent({ targetType: 'JOB', targetId: 5, source: 'OTHER', isAd: false })
      ?.exposureId,
    null,
  );
});

test('취준고민과 모집글 대상은 일반 카드 노출을 보내지 않는다', () => {
  for (const targetType of ['CONCERN', 'RECRUITMENT_POST'] as const) {
    assert.equal(
      cardImpressionEvent({ targetType, targetId: 1, source: 'LIST', isAd: false }),
      null,
    );
  }
});

test('광고 카드는 일반 카드 노출을 보내지 않는다', () => {
  for (const targetType of ['JOB', 'BOOTCAMP'] as const) {
    assert.equal(
      cardImpressionEvent({ targetType, targetId: 1, source: 'LIST', isAd: true }),
      null,
    );
  }
});

test('자리가 정해지지 않은 카드는 일반 카드 노출을 보내지 않는다', () => {
  assert.equal(
    cardImpressionEvent({ targetType: 'JOB', targetId: 1, source: undefined, isAd: false }),
    null,
  );
});

test('일반 카드 노출이 한 묶음 10건으로 나가 요청당 상한(20건)을 넘지 않는다', () => {
  const { queue, posted } = setup();
  for (let id = 1; id <= 25; id += 1) {
    queue.push(cardImpression(id));
  }
  queue.flush();
  assert.deepEqual(
    posted.map((request) => request.events.length),
    [10, 10, 5],
  );
  assert.equal(
    posted.every((request) => request.events.every((event) => event.type === 'CARD_IMPRESSION')),
    true,
  );
});

test('새 페이지 조회가 시작되면 다시 센다', () => {
  const registry = createImpressionRegistry();
  assert.equal(registry.claim(impression(1)), true);
  registry.reset();
  assert.equal(registry.claim(impression(1)), true);
});

class HttpFailure extends Error {
  constructor(readonly status: number) {
    super(`failed: ${status}`);
  }
}

function retrySetup(results: Array<'ok' | Error>) {
  let calls = 0;
  const timers: { callback: () => void; ms: number }[] = [];
  const done = sendWithOneRetry(
    async () => {
      const result = results[calls++];
      if (result instanceof Error) {
        throw result;
      }
    },
    (callback, ms) => timers.push({ callback, ms }),
  );
  return { done, timers, calls: () => calls };
}

const flushMicrotasks = () => new Promise((resolve) => setImmediate(resolve));

test('네트워크 오류와 서버 오류만 다시 보낼 만한 실패다', () => {
  assert.equal(isRetryableFailure(new TypeError('Failed to fetch')), true);
  assert.equal(isRetryableFailure(new HttpFailure(500)), true);
  assert.equal(isRetryableFailure(new HttpFailure(503)), true);
  assert.equal(isRetryableFailure(new HttpFailure(400)), false);
  assert.equal(isRetryableFailure(new HttpFailure(429)), false);
  // 202 는 본문이 없어 `response.json()` 이 던진다. 성공이므로 다시 보내지 않는다.
  assert.equal(isRetryableFailure(new SyntaxError('Unexpected end of JSON input')), false);
});

test('성공하면 다시 보내지 않는다', async () => {
  const { done, timers, calls } = retrySetup(['ok']);
  await done;
  assert.equal(calls(), 1);
  assert.equal(timers.length, 0);
});

test('실패하면 3초 뒤 한 번만 다시 보낸다', async () => {
  const { done, timers, calls } = retrySetup([new TypeError('Failed to fetch'), 'ok']);
  await flushMicrotasks();
  assert.equal(calls(), 1);
  assert.equal(timers.length, 1);
  assert.equal(timers[0]?.ms, RETRY_DELAY_MS);
  timers[0]?.callback();
  await done;
  assert.equal(calls(), 2);
});

test('다시 보내도 실패하면 버리고 더 보내지 않는다', async () => {
  const { done, timers, calls } = retrySetup([new HttpFailure(502), new HttpFailure(502), 'ok']);
  await flushMicrotasks();
  timers[0]?.callback();
  await done;
  assert.equal(calls(), 2);
  assert.equal(timers.length, 1);
});

test('다시 보낼 만한 실패가 아니면 그대로 버린다', async () => {
  const { done, timers, calls } = retrySetup([new HttpFailure(400), 'ok']);
  await done;
  assert.equal(calls(), 1);
  assert.equal(timers.length, 0);
});
