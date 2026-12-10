import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSignInStorageChange, REFRESH_TOKEN_KEY } from './tokenStorageEvent';

test('리프레시 토큰 키의 변경은 로그인 변경이다', () => {
  assert.equal(REFRESH_TOKEN_KEY, 'ogonggo.web.refreshToken');
  assert.equal(isSignInStorageChange('ogonggo.web.refreshToken'), true);
});

test('키가 없는 변경(localStorage.clear)은 로그인 변경이다', () => {
  assert.equal(isSignInStorageChange(null), true);
});

test('PostHog 키의 변경은 로그인 변경이 아니다', () => {
  assert.equal(isSignInStorageChange('ph_phc_xxx_posthog'), false);
});

test('다른 앱 키의 변경은 로그인 변경이 아니다', () => {
  assert.equal(isSignInStorageChange('ogonggo.web.recentSearch'), false);
});

test('액세스 토큰 키의 변경은 로그인 변경이 아니다', () => {
  assert.equal(isSignInStorageChange('ogonggo.web.accessToken'), false);
});
