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

test('기업 정보 탭이 없으면(기본) 탭은 둘뿐이다', () => {
  assert.equal(orderedTabs(false).length, 2);
  assert.equal(orderedTabs(true).length, 2);
  assert.deepEqual(orderedTabs(false, false), orderedTabs(false));
  assert.deepEqual(orderedTabs(true, false), orderedTabs(true));
});

test('기업 정보 탭은 있으면 스위치 값과 상관없이 맨 뒤다', () => {
  assert.deepEqual(
    orderedTabs(false, true).map((tab) => tab.value),
    ['analysis', 'original', 'company'],
  );
  assert.deepEqual(
    orderedTabs(true, true).map((tab) => tab.value),
    ['original', 'analysis', 'company'],
  );
  assert.equal(orderedTabs(false, true).at(-1)?.label, '기업 정보');
});

test('기업 정보 탭이 있어도 기본 탭은 그대로다', () => {
  assert.equal(resolveTab(null, false, true), 'analysis');
  assert.equal(resolveTab(null, true, true), 'original');
  assert.equal(resolveTab('nope', false, true), 'analysis');
  assert.equal(resolveTab('original', false, true), 'original');
  assert.equal(resolveTab('analysis', true, true), 'analysis');
});

test('?tab=company 는 기업 정보 탭이 있는 공고에서만 통한다', () => {
  assert.equal(resolveTab('company', false, true), 'company');
  assert.equal(resolveTab('company', true, true), 'company');
  // 탭이 없는 공고에서는 모르는 값과 같이 기본 탭으로 떨어진다.
  assert.equal(resolveTab('company', false), 'analysis');
  assert.equal(resolveTab('company', true), 'original');
  assert.equal(resolveTab('company', false, false), 'analysis');
});

test('기업 정보 탭으로 갈 때는 언제나 ?tab=company 를 넣는다', () => {
  assert.equal(tabParamFor('company', false), 'company');
  assert.equal(tabParamFor('company', true), 'company');
});
