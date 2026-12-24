import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewJob } from './new-job';

const at = (kst: string) => Date.parse(`${kst}+09:00`);

test('한국 날짜로 오늘 등록된 공고는 새 공고다', () => {
  assert.equal(isNewJob('2026-12-22T00:00:00', at('2026-12-22T23:59:59')), true);
  // 한국 오전 9시 전후로 UTC 날짜가 달라도 같은 날이다.
  assert.equal(isNewJob('2026-12-22T08:30:00', at('2026-12-22T10:00:00')), true);
});

test('어제 등록된 공고는 24시간이 안 지났어도 새 공고가 아니다', () => {
  assert.equal(isNewJob('2026-12-21T16:00:00', at('2026-12-22T12:46:00')), false);
  assert.equal(isNewJob('2026-12-21T23:59:59.365861', at('2026-12-22T00:00:00')), false);
});

test('등록 시각이 없거나 읽을 수 없으면 새 공고가 아니다', () => {
  assert.equal(isNewJob(undefined), false);
  assert.equal(isNewJob('not-a-date'), false);
});
