import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostNames, pickLogo } from './hostLogo';

test('주최 칸을 나누고 법인 표기를 뺀다', () => {
  assert.deepEqual(hostNames('아이티윌/고용노동부'), ['아이티윌', '고용노동부']);
  assert.deepEqual(hostNames('(주)여기어때컴퍼니'), ['여기어때']);
  assert.deepEqual(hostNames('퍼니메이드/퍼니메이드'), ['퍼니메이드']);
});

test('이름이 같고 로고가 있는 회사만 고른다', () => {
  const companies = [
    { companyName: '오라클자바교육학원', logoUrl: 'https://x.test/other.png' },
    { companyName: '(주)오라클', logoUrl: null },
    { companyName: '㈜ 오라클', logoUrl: 'https://x.test/a.png' },
  ];
  assert.equal(pickLogo('오라클', companies), 'https://x.test/a.png');
  assert.equal(pickLogo('자바', companies), undefined);
});
