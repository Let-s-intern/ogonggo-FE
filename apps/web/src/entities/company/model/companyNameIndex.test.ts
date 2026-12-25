import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCompanyNameIndex, companyIdOfName, normalizeCompanyName } from './companyNameIndex';

/** 기업관 목록에서 온 것처럼 꾸민 회사들. id 와 이름은 운영 값이다. */
const COMPANIES = [
  { companyId: 85, name: 'LG CNS', legalName: '(주)엘지씨엔에스' },
  { companyId: 261, name: 'GC녹십자', legalName: '(주)녹십자' },
  { companyId: 350, name: 'BGF리테일', legalName: '(주)비지에프리테일' },
];
const index = buildCompanyNameIndex(COMPANIES);

test('법인 표기, 공백, 영문 대소문자를 떼고 비교한다', () => {
  for (const name of [
    '(주)녹십자',
    '（주）녹십자',
    '(주）녹십자',
    '㈜녹십자',
    '주식회사 녹십자',
    '녹십자 유한회사',
    '녹십자 유한책임회사',
    '녹십자(유)',
    ' 녹 십 자 ',
  ]) {
    assert.equal(normalizeCompanyName(name), '녹십자', name);
  }
  assert.equal(normalizeCompanyName('LG CNS'), 'lgcns');
});

test('이름과 법인명으로 찾는다', () => {
  assert.equal(companyIdOfName(index, '(주)비지에프리테일'), 350);
  assert.equal(companyIdOfName(index, 'lg cns'), 85);
  assert.equal(companyIdOfName(index, '없는회사'), undefined);
});

test('두 회사에 걸리는 이름은 버린다', () => {
  const duplicated = buildCompanyNameIndex([
    { companyId: 901, name: '가나다', legalName: '(주)가나다' },
    { companyId: 902, name: '가나다상사', legalName: '주식회사 가나다' },
    { companyId: 903, name: '가 나 다' },
  ]);
  assert.equal(companyIdOfName(duplicated, '가나다'), undefined);
  assert.equal(companyIdOfName(duplicated, '가나다상사'), 902);
});
