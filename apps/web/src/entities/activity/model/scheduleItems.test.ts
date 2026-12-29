import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleItems } from './scheduleItems';

test('이름과 날짜가 있는 줄을 날짜와 이름으로 읽는다', () => {
  assert.deepEqual(
    scheduleItems(
      '<p>- 접수기간: 2026. 12. 21.(월) ~ 2027. 1. 8.(금) 18:00까지<br />- 발표: 2027년 1월 5일(화), 개별 연락<br />- 모집: 1/10(일)까지</p>',
    ),
    [
      { date: '12/21 ~ 1/8', label: '접수기간 (18:00까지)' },
      { date: '1/5', label: '발표 (개별 연락)' },
      { date: '~ 1/10', label: '모집' },
    ],
  );
});

test('소제목 다음 줄의 날짜는 소제목을 이름으로 쓴다', () => {
  assert.deepEqual(scheduleItems('<p><strong>결과 발표</strong><br />2027.02.19</p>'), [
    { date: '2/19', label: '결과 발표' },
  ]);
});

test('날짜로 읽지 못한 줄은 원문 그대로 둔다', () => {
  const html = '<p><strong>활동기간</strong><br />2027년 2월 ~ 12월</p>';
  assert.deepEqual(scheduleItems(html), [{ html }]);
});
