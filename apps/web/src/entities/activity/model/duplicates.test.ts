import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDuplicates } from './duplicates';

const base = {
  kind: 'contest' as const,
  recruitStart: '2026-12-21',
  recruitEnd: '2027-01-31',
};

test('띄어쓰기와 괄호만 다른 같은 제목은 최근 글만 남긴다', () => {
  const found = findDuplicates([
    { ...base, id: 1, title: '감성사운드 AI 작곡 콘테스트' },
    { ...base, id: 2, title: '[감성사운드] AI작곡 콘테스트' },
  ]);
  assert.deepEqual([...found], [[1, 2]]);
});

test('제목이 달라도 본문이 거의 같으면 같은 글이다', () => {
  const detailHtml = `<p>${Array.from({ length: 80 }, (_, i) => `${i}번째 안내 문장`).join(' ')}</p>`;
  const found = findDuplicates([
    { ...base, id: 1, title: '겨울방학 챌린지', detailHtml },
    { ...base, id: 2, title: '광고 콘텐츠 세 개', detailHtml: `${detailHtml}<p>추가</p>` },
  ]);
  assert.deepEqual([...found], [[1, 2]]);
});

test('접수 기간이 다르거나 신청 주소만 같은 글은 따로 둔다', () => {
  const applyUrl = 'https://example.com/apply';
  const found = findDuplicates([
    { ...base, id: 1, title: '디스코걸즈', applyUrl },
    { ...base, id: 2, title: '내 친구 미호', applyUrl },
    { ...base, id: 3, title: '디스코걸즈', recruitStart: '2026-06-01', recruitEnd: '2026-07-01' },
  ]);
  assert.equal(found.size, 0);
});
