import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countTokens,
  detectScript,
  normalizeQuery,
  parseSearchLogBody,
  type ParsedSearchLog,
} from './searchLogBody';

const search = (overrides: Record<string, unknown> = {}) => ({
  type: 'search',
  search_id: 'search-1',
  scope: 'jobs',
  trigger: 'enter',
  q: '백엔드',
  ...overrides,
});

function parsedSearch(overrides: Record<string, unknown> = {}) {
  const parsed = parseSearchLogBody(search(overrides));
  assert.equal(parsed?.type, 'search');
  return parsed as Extract<ParsedSearchLog, { type: 'search' }>;
}

test('정규화는 앞뒤 공백을 지우고 소문자로 바꾸고 이어진 공백을 하나로 줄인다', () => {
  const cases: [string, string][] = [
    ['  백엔드  ', '백엔드'],
    ['React  Native', 'react native'],
    ['Java\t\n 개발자', 'java 개발자'],
    ['SK하이닉스', 'sk하이닉스'],
    ['   ', ''],
  ];
  for (const [input, expected] of cases) {
    assert.equal(normalizeQuery(input), expected, input);
  }
});

test('단어 수는 공백으로 나눈 수이고 빈 검색어는 0 이다', () => {
  const cases: [string, number][] = [
    ['백엔드', 1],
    ['  백엔드   신입  ', 2],
    ['react native 개발자', 3],
    ['   ', 0],
  ];
  for (const [input, expected] of cases) {
    assert.equal(countTokens(input), expected, input);
  }
});

test('문자 종류는 한글, 라틴, 섞임, 숫자로 가른다', () => {
  const cases: [string, string | null][] = [
    ['백엔드', 'hangul'],
    ['고용24', 'hangul'],
    ['ㅂㅇ', 'hangul'],
    ['react', 'latin'],
    ['java 17', 'latin'],
    ['c++', 'latin'],
    ['SK하이닉스', 'mixed'],
    ['react 개발자', 'mixed'],
    ['2026', 'digit'],
    ['2026 12', 'digit'],
    ['!!!', null],
    ['', null],
  ];
  for (const [input, expected] of cases) {
    assert.equal(detectScript(input), expected, input);
  }
});

test('검색은 정규화, 글자 수, 단어 수, 문자 종류를 서버에서 채운다', () => {
  const { search: row, user } = parsedSearch({ q: '  React   개발자 ' });
  assert.equal(row.q_raw, '  React   개발자 ');
  assert.equal(row.q_normalized, 'react 개발자');
  assert.equal(row.q_length, 9);
  assert.equal(row.token_count, 2);
  assert.equal(row.script, 'mixed');
  assert.equal(user, null);
  assert.equal(row.user_id, null);
});

test('필터는 JSON 문자열로 두고 없으면 null 이다', () => {
  assert.equal(
    parsedSearch({ filters: { region: ['SEOUL'] } }).search.filters,
    '{"region":["SEOUL"]}',
  );
  assert.equal(parsedSearch().search.filters, null);
});

test('검색어는 200자, 그 밖의 문자열은 500자에서 자른다', () => {
  const { search: row } = parsedSearch({ q: '가'.repeat(250), entry: 'a'.repeat(600) });
  assert.equal(row.q_raw.length, 200);
  assert.equal(row.q_length, 200);
  assert.equal(row.entry?.length, 500);
});

test('자를 때 이모지를 반으로 가르지 않는다', () => {
  const { search: row } = parsedSearch({ q: '😀'.repeat(201) });
  assert.equal(Array.from(row.q_raw).length, 200);
  assert.equal(row.q_raw, '😀'.repeat(200));
});

test('정수가 아닌 숫자는 null 로 둔다', () => {
  assert.equal(parsedSearch({ viewport_width: 390.5 }).search.viewport_width, null);
  assert.equal(parsedSearch({ viewport_width: '390' }).search.viewport_width, null);
  assert.equal(parsedSearch({ viewport_width: 390 }).search.viewport_width, 390);
  const parsed = parseSearchLogBody({
    type: 'result',
    search_id: 'search-1',
    result_count: 12,
    latency_ms: Number.NaN,
    sort: 'LATEST',
  });
  assert.deepEqual(parsed, {
    type: 'result',
    result: { search_id: 'search-1', result_count: 12, latency_ms: null, sort: 'LATEST' },
  });
});

test('회원 정보는 회원 id 가 정수일 때만 싣고 search 행에 id 와 역할을 채운다', () => {
  const { search: row, user } = parsedSearch({
    user: { user_id: 7, role: 'USER', status: 'ACTIVE', name: '홍길동', phone: '010' },
  });
  assert.equal(row.user_id, 7);
  assert.equal(row.user_role, 'USER');
  assert.equal(user?.name, '홍길동');
  assert.equal(user?.organization_name, null);
  assert.equal('phone' in (user ?? {}), false);
  assert.equal(parsedSearch({ user: { user_id: '7', role: 'USER' } }).user, null);
});

test('클릭의 대상 id 는 문자열로 둔다', () => {
  const parsed = parseSearchLogBody({
    type: 'click',
    search_id: 'search-1',
    target_type: 'job',
    target_id: 101,
    position: 3,
    page: 1,
    ms_since_search: 4200,
  });
  assert.deepEqual(parsed, {
    type: 'click',
    click: {
      search_id: 'search-1',
      target_type: 'job',
      target_id: '101',
      position: 3,
      page: 1,
      ms_since_search: 4200,
    },
  });
});

test('정해진 값이 아니거나 필수 값이 빠지면 거부한다', () => {
  const invalid: unknown[] = [
    null,
    [],
    'search',
    { type: 'view', search_id: 'search-1' },
    search({ scope: 'companies' }),
    search({ trigger: 'voice' }),
    search({ device: 'tablet' }),
    search({ search_id: '' }),
    search({ search_id: 1 }),
    search({ q: '   ' }),
    search({ q: undefined }),
    { type: 'result' },
    { type: 'click', search_id: 'search-1', target_type: 'ad' },
    { type: 'click', search_id: 'search-1' },
  ];
  for (const body of invalid) {
    assert.equal(parseSearchLogBody(body), null, JSON.stringify(body));
  }
});

test('비어 있는 선택 값은 거부하지 않고 null 로 둔다', () => {
  const { search: row } = parsedSearch({ device: null, session_id: undefined });
  assert.equal(row.device, null);
  assert.equal(row.session_id, null);
});
