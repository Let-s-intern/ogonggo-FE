import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultTab, orderedTabs, resolveTab, tabParamFor } from './tabOrder';

test('스위치가 꺼져 있으면 지금처럼 분석이 먼저다', () => {
  assert.deepEqual(
    orderedTabs(false).map((tab) => tab.value),
    ['analysis', 'original'],
  );
  assert.equal(defaultTab(false), 'analysis');
  assert.equal(resolveTab(null, false), 'analysis');
});

test('스위치를 켜면 원문이 첫 탭이고 먼저 열린다', () => {
  assert.deepEqual(
    orderedTabs(true).map((tab) => tab.value),
    ['original', 'analysis'],
  );
  assert.equal(defaultTab(true), 'original');
  assert.equal(resolveTab(null, true), 'original');
});

test('주소의 ?tab= 는 스위치 값보다 우선한다', () => {
  assert.equal(resolveTab('analysis', true), 'analysis');
  assert.equal(resolveTab('original', false), 'original');
});

test('모르는 ?tab= 값은 무시하고 기본 탭이다', () => {
  assert.equal(resolveTab('nope', false), 'analysis');
  assert.equal(resolveTab('nope', true), 'original');
});

test('기본 탭으로 갈 때는 ?tab= 를 지우고, 아니면 넣는다', () => {
  // 꺼짐: 기존 동작과 같다.
  assert.equal(tabParamFor('analysis', false), null);
  assert.equal(tabParamFor('original', false), 'original');
  // 켜짐: 원문이 기본이라 분석으로 갈 때만 값을 넣는다.
  assert.equal(tabParamFor('original', true), null);
  assert.equal(tabParamFor('analysis', true), 'analysis');
});
