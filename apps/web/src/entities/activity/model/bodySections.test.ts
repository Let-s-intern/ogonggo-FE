import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capacityFromBody, splitBody } from './bodySections';

test('기호가 붙은 소제목대로 나누고 섹션 제목과 같은 소제목은 지운다', () => {
  const sections = splitBody(
    '<p>새 제품을 알리는 콘텐츠를 만들어요.</p><p>■ 모집대상</p><p>- 대학생</p><p>■ 활동기간</p><p>3개월</p><p>■ 활동혜택</p><p>① 활동비</p><p>■ 문 의</p><p>담당 부서</p>',
  );
  assert.deepEqual(sections, {
    intro: '<p>새 제품을 알리는 콘텐츠를 만들어요.</p>',
    eligibility: '<p>- 대학생</p>',
    schedule: '<p><strong>활동기간</strong><br />3개월</p>',
    benefits: '<p>① 활동비</p>',
    apply: '<p><strong>문 의</strong><br />담당 부서</p>',
  });
});

test('굵은 소제목과 내용이 한 문단에 있어도 나누고 태그 짝을 맞춘다', () => {
  const { schedule, eligibility } = splitBody(
    '<p><strong>지원 자격<br />누구나</strong></p><p><strong>■ 모집 일정</strong><br />1월</p>',
  );
  assert.equal(eligibility, '<p><strong>누구나</strong></p>');
  assert.equal(schedule, '<p>1월</p>');
});

test('같은 기호의 모르는 소제목은 앞 섹션을 끝내고 기타 안내로 간다', () => {
  const sections = splitBody('<p>■ 지원자격</p><p>누구나</p><p>■ 회사 이야기</p><p>설명</p>');
  assert.equal(sections.eligibility, '<p>누구나</p>');
  assert.equal(sections.etc, '<p><strong>회사 이야기</strong><br />설명</p>');
});

test('모집개요 아래 항목은 하나씩 제 섹션으로 보낸다', () => {
  const sections = splitBody(
    '<h3>[모집개요]</h3><ul><li>모집대상: 대학생</li><li>접수기간: 1월</li><li>후원: 서울시</li></ul>',
  );
  assert.equal(sections.eligibility, '<p>· 모집대상: 대학생</p>');
  assert.equal(sections.schedule, '<p>· 접수기간: 1월</p>');
  assert.equal(sections.etc, '<p>· 후원: 서울시</p>');
});

test('시상 내역의 대상(1팀)은 지원 대상으로 보지 않는다', () => {
  const sections = splitBody('<p>■ 시상내역</p><p>- 대상(1팀): 60만 원</p><p>대상: 100만 원</p>');
  assert.deepEqual(Object.keys(sections), ['benefits']);
});

test('이미지는 모두 빼고 글 제목을 되풀이하는 항목도 뺀다', () => {
  const sections = splitBody(
    '<p><img src="https://a.b/c.png" /></p><p>■ 모집명</p><p>서포터즈 1기</p><p>■ 활동내용</p><p>월 2회 취재<img src="https://a.b/d.png" /></p>',
  );
  assert.deepEqual(sections, { content: '<p>월 2회 취재</p>' });
});

test('소제목 앞의 글은 인사와 구호를 빼고 문장만 고른다', () => {
  const { intro } = splitBody(
    '<p>서포터즈 1기 모집</p><p><br /></p><p>안녕하세요, 저희입니다!</p><p>지역 축제를 알릴 대학생을 모집합니다.</p><p>■ 활동내용</p><p>취재</p>',
  );
  assert.equal(intro, '<p>지역 축제를 알릴 대학생을 모집합니다.</p>');
});

test('태그 없이 줄바꿈만 있는 글도 나눈다', () => {
  assert.equal(splitBody('소개\n\n■ 참가 자격\n청년').eligibility, '<p>청년</p>');
});

test('소제목이 없으면 소개 글만 남는다', () => {
  assert.deepEqual(splitBody('<p>활동 내용이 궁금하다면 홈페이지를 봐 주세요.</p>'), {
    intro: '<p>활동 내용이 궁금하다면 홈페이지를 봐 주세요.</p>',
  });
});

test('본문에 분명하게 적힌 모집 인원만 읽는다', () => {
  assert.equal(capacityFromBody('<p>※모집인원</p><p>- 10명</p>'), '10명');
  assert.equal(capacityFromBody('<p>모집 인원: 총 30명</p>'), '30명');
  assert.equal(capacityFromBody('<p>모집 인원: 최대 3팀 / 팀당 3명</p>'), undefined);
  assert.equal(capacityFromBody('<p>모집 인원: 5명</p><p>모집 인원: 7명</p>'), undefined);
});
