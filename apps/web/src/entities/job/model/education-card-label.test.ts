import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobCardEducationLabel } from './education-card-label';

test('학력무관·전문학사·학사·석사·박사는 카드 문구가 있다', () => {
  assert.equal(jobCardEducationLabel('ANY'), '학력무관');
  assert.equal(jobCardEducationLabel('ASSOCIATE'), '전문학사 이상');
  assert.equal(jobCardEducationLabel('BACHELOR'), '학사 이상');
  assert.equal(jobCardEducationLabel('MASTER'), '석사 이상');
  assert.equal(jobCardEducationLabel('DOCTORATE'), '박사 이상');
});

test('고졸은 카드에 표기하지 않는다', () => {
  assert.equal(jobCardEducationLabel('HIGH_SCHOOL'), undefined);
});

test('값이 없거나 모르는 값이면 표기하지 않는다', () => {
  assert.equal(jobCardEducationLabel(undefined), undefined);
  assert.equal(jobCardEducationLabel('UNKNOWN' as never), undefined);
});
