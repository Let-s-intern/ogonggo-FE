import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deviceOf,
  readSearchFor,
  referrerPath,
  readSessionId,
  rememberSearch,
  takeSearchForResult,
  type LastSearch,
  type SearchLogStorage,
} from './searchLogSession';

function memoryStorage(): SearchLogStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

const blockedStorage: SearchLogStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

const lastSearch = (overrides: Partial<LastSearch> = {}): LastSearch => ({
  searchId: 'search-1',
  scope: 'jobs',
  q: '백엔드',
  createdAt: 1000,
  resultSent: false,
  ...overrides,
});

test('기기는 768px 보다 좁으면 mobile, 아니면 desktop 이다', () => {
  assert.equal(deviceOf(375), 'mobile');
  assert.equal(deviceOf(767), 'mobile');
  assert.equal(deviceOf(768), 'desktop');
  assert.equal(deviceOf(1440), 'desktop');
});

test('session_id 는 한 번 만들면 같은 저장소에서 계속 같다', () => {
  const storage = memoryStorage();
  let made = 0;
  const newId = () => `session-${++made}`;
  assert.equal(readSessionId(storage, newId), 'session-1');
  assert.equal(readSessionId(storage, newId), 'session-1');
  assert.equal(made, 1);
});

test('저장소를 못 쓰면 session_id 는 null 이다', () => {
  assert.equal(
    readSessionId(blockedStorage, () => 'x'),
    null,
  );
});

test('마지막 검색은 scope 와 정규화한 검색어가 같을 때만 찾는다', () => {
  const storage = memoryStorage();
  rememberSearch(storage, lastSearch({ q: 'React  Native' }));
  assert.equal(readSearchFor(storage, 'jobs', ' react native ')?.searchId, 'search-1');
  assert.equal(readSearchFor(storage, 'jobs', '프론트엔드'), null);
  assert.equal(readSearchFor(storage, 'bootcamps', 'React Native'), null);
});

test('마지막 검색은 scope 마다 따로 둔다', () => {
  const storage = memoryStorage();
  rememberSearch(storage, lastSearch({ searchId: 'jobs-1', scope: 'jobs', q: '데이터' }));
  rememberSearch(storage, lastSearch({ searchId: 'bootcamps-1', scope: 'bootcamps', q: '데이터' }));
  assert.equal(readSearchFor(storage, 'jobs', '데이터')?.searchId, 'jobs-1');
  assert.equal(readSearchFor(storage, 'bootcamps', '데이터')?.searchId, 'bootcamps-1');
});

test('결과는 한 검색에 한 번만 꺼내고, 꺼낸 뒤에도 클릭용으로 남는다', () => {
  const storage = memoryStorage();
  rememberSearch(storage, lastSearch());
  assert.equal(takeSearchForResult(storage, 'jobs', '백엔드')?.searchId, 'search-1');
  assert.equal(takeSearchForResult(storage, 'jobs', '백엔드'), null);
  assert.equal(readSearchFor(storage, 'jobs', '백엔드')?.resultSent, true);
});

test('새 검색이 마지막 검색을 덮는다', () => {
  const storage = memoryStorage();
  rememberSearch(storage, lastSearch({ resultSent: true }));
  rememberSearch(storage, lastSearch({ searchId: 'search-2' }));
  assert.equal(takeSearchForResult(storage, 'jobs', '백엔드')?.searchId, 'search-2');
});

test('저장된 값이 깨졌거나 저장소를 못 쓰면 검색이 없는 것으로 본다', () => {
  const broken: SearchLogStorage = { getItem: () => '{"searchId":1}', setItem: () => undefined };
  assert.equal(readSearchFor(broken, 'jobs', '백엔드'), null);
  assert.equal(readSearchFor(blockedStorage, 'jobs', '백엔드'), null);
  assert.equal(takeSearchForResult(blockedStorage, 'jobs', '백엔드'), null);
  assert.doesNotThrow(() => rememberSearch(blockedStorage, lastSearch()));
});

test('referrer_path 는 같은 사이트면 경로와 쿼리, 다른 사이트면 origin 이다', () => {
  const origin = 'https://www.ogonggo.co.kr';
  assert.equal(referrerPath('https://www.ogonggo.co.kr/jobs?page=2', origin), '/jobs?page=2');
  assert.equal(
    referrerPath('https://www.google.com/search?q=%EC%98%A4%EA%B3%B5%EA%B3%A0', origin),
    'https://www.google.com',
  );
  assert.equal(referrerPath('', origin), null);
  assert.equal(referrerPath('not a url', origin), null);
});
