import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripAuthParams, stripAuthParamsFromUrl } from './stripAuthParams';

const CALLBACK = 'https://www.ogonggo.co.kr/auth/letscareer/callback';

test('이메일 로그인 콜백의 token·refreshToken 을 지운다', () => {
  assert.equal(stripAuthParamsFromUrl(`${CALLBACK}?token=a.b.c&refreshToken=d.e.f`), CALLBACK);
});

test('소셜 로그인 콜백의 result 를 지운다', () => {
  assert.equal(stripAuthParamsFromUrl(`${CALLBACK}?result=eyJhbGciOi`), CALLBACK);
});

test('다른 쿼리는 남긴다', () => {
  assert.equal(
    stripAuthParamsFromUrl(`${CALLBACK}?utm_source=kakao&token=a&page=2`),
    `${CALLBACK}?utm_source=kakao&page=2`,
  );
});

test('토큰이 없는 주소와 주소가 아닌 값은 그대로 둔다', () => {
  assert.equal(
    stripAuthParamsFromUrl('https://www.ogonggo.co.kr/jobs/1?sort=latest'),
    'https://www.ogonggo.co.kr/jobs/1?sort=latest',
  );
  assert.equal(stripAuthParamsFromUrl('$direct'), '$direct');
  assert.equal(stripAuthParamsFromUrl('token=abc'), 'token=abc');
  assert.equal(
    stripAuthParamsFromUrl('https://www.ogonggo.co.kr/?mytoken=1'),
    'https://www.ogonggo.co.kr/?mytoken=1',
  );
});

test('이벤트 속성·$set·$set_once 의 주소 값을 모두 고친다', () => {
  const dirty = `${CALLBACK}?token=a&refreshToken=b`;
  const event = stripAuthParams({
    properties: {
      $current_url: dirty,
      $session_entry_url: dirty,
      $pathname: '/auth/letscareer/callback',
      count: 3,
    },
    $set: { $current_url: dirty },
    $set_once: { $initial_current_url: dirty },
  });
  assert.equal(event.properties.$current_url, CALLBACK);
  assert.equal(event.properties.$session_entry_url, CALLBACK);
  assert.equal(event.properties.$pathname, '/auth/letscareer/callback');
  assert.equal(event.properties.count, 3);
  assert.equal(event.$set?.$current_url, CALLBACK);
  assert.equal(event.$set_once?.$initial_current_url, CALLBACK);
});
