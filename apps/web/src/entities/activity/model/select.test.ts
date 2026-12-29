import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDateRange, formatDuration, formatReward } from './format';
import { filterOptions, selectActivities, type SelectActivitiesParams } from './select';
import type { Activity } from './types';

const TODAY = '2026-12-29';
const make = (id: number, values: Partial<Activity>): Activity => ({
  id,
  kind: 'activity',
  title: `글 ${id}`,
  host: '가상회사',
  categoryCode: 'etc',
  category: '기타',
  sourceUrl: 'https://example.com',
  ...values,
});

const ALL = [
  make(1, { recruitEnd: '2026-12-28' }),
  make(2, { recruitEnd: '2027-01-01', category: '서포터즈 · 마케터', region: '서울, 경기' }),
  make(3, { recruitStart: '2027-01-05', recruitEnd: '2027-01-20' }),
  make(4, { activityStart: '2027-02-01', activityEnd: '2027-04-30' }),
  make(5, { kind: 'contest', recruitEnd: '2027-01-02', target: '대학생', reward: 500 }),
  make(6, { kind: 'contest', recruitEnd: '2027-01-15', target: '대상 제한 없음', reward: 99 }),
  make(7, { kind: 'contest', recruitEnd: '2027-01-10', target: '청소년' }),
];
const ids = (params: Partial<SelectActivitiesParams>) =>
  selectActivities(ALL, { status: 'open', sort: 'DEADLINE', ...params }, TODAY).map(({ id }) => id);

test('마감이 지난 글은 빠지고, 접수 상태로 나뉘며, 상시 모집은 마감일순의 맨 뒤다', () => {
  assert.deepEqual(ids({}), [2, 5, 7, 6, 4]);
  assert.deepEqual(ids({ sort: 'LATEST' }), [7, 6, 5, 4, 2]);
  assert.deepEqual(ids({ status: 'closing' }), [2]);
  assert.deepEqual(ids({ status: 'upcoming' }), [3]);
});

test('종류와 필터를 함께 건다', () => {
  assert.deepEqual(ids({ kind: 'activity', filters: { field: '마케터', region: '경기' } }), [2]);
  assert.deepEqual(ids({ kind: 'activity', filters: { period: '2-3' } }), [4]);
  assert.deepEqual(ids({ kind: 'contest', filters: { target: '대학생' } }), [5, 6]);
  assert.deepEqual(ids({ kind: 'contest', filters: { reward: '500-1000' } }), [5]);
  assert.deepEqual(ids({ kind: 'contest', filters: { reward: '0-100' } }), [6]);
  assert.deepEqual(ids({ filters: { field: '없는 분야' } }), []);
});

test('선택지는 그 종류의 글에 있는 이름만 보이고 제한 없음은 뺀다', () => {
  assert.deepEqual(filterOptions(ALL, 'contest', 'target'), [
    { value: '대학생' },
    { value: '청소년' },
  ]);
});

test('기간·상금·날짜를 화면 문구로 적는다', () => {
  assert.equal(formatDuration({ activityStart: '2027-02-01', activityEnd: '2027-04-30' }), '3개월');
  assert.equal(formatDuration({ activityStart: '2027-02-01', activityEnd: '2027-02-21' }), '3주');
  assert.equal(formatDuration({ activityStart: '2027-02-01', activityEnd: '2027-02-01' }), '1일');
  assert.equal(formatDuration({ activityStart: '2027-02-01' }), undefined);
  assert.equal(formatReward(1000), '1,000만원');
  assert.equal(formatReward(12000), '1억 2,000만원');
  assert.equal(formatReward(10000), '1억원');
  assert.equal(formatDateRange('2026-12-21', '2027-01-10'), '12/21 ~ 1/10');
  assert.equal(formatDateRange(undefined, '2027-01-10'), '~ 1/10');
});
