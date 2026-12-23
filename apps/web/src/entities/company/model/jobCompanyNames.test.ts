import { test } from 'node:test';
import assert from 'node:assert/strict';
import table from './jobCompanyNames.json';
import {
  buildCompanyNameIndex,
  companyIdOfJob,
  companyIdOfName,
  jobCompanyNamesOf,
  normalizeCompanyName,
} from './jobCompanyNames';

const first = table.companies[0]!;

test('표에 없는 회사는 기업관 이름 하나만 돌려준다', () => {
  assert.deepEqual(jobCompanyNamesOf({ companyId: -1, name: '없는회사' }), ['없는회사']);
});

test('표에 있는 회사는 표의 회사명을 돌려준다', () => {
  assert.deepEqual(
    jobCompanyNamesOf({ companyId: first.companyId, name: first.name }),
    first.jobCompanyNames,
  );
  assert.deepEqual(
    jobCompanyNamesOf({ companyId: first.companyId, name: first.name, crno: first.crno }),
    first.jobCompanyNames,
  );
});

test('법인등록번호가 표와 다르면 표를 쓰지 않는다', () => {
  assert.deepEqual(
    jobCompanyNamesOf({ companyId: first.companyId, name: '다른회사', crno: '0000000000000' }),
    ['다른회사'],
  );
});

test('표에 같은 회사 id 가 두 번 나오지 않는다', () => {
  const ids = table.companies.map((company) => company.companyId);
  assert.equal(new Set(ids).size, ids.length);
});

test('법인등록번호는 13자리 숫자다', () => {
  for (const company of table.companies) {
    assert.match(company.crno, /^\d{13}$/, company.name);
  }
});

test('회사마다 공고 회사명이 하나 이상 있고 빈 값이 없다', () => {
  for (const company of table.companies) {
    assert.ok(company.jobCompanyNames.length > 0, company.name);
    for (const name of company.jobCompanyNames) {
      assert.ok(name.trim().length > 0, company.name);
    }
  }
});

test('같은 공고 회사명이 두 회사에 걸리지 않는다', () => {
  const owner = new Map<string, number>();
  for (const company of table.companies) {
    for (const name of company.jobCompanyNames) {
      const key = normalizeCompanyName(name);
      const other = owner.get(key);
      assert.ok(other === undefined || other === company.companyId, `${name} (${company.name})`);
      owner.set(key, company.companyId);
    }
  }
});

/** 기업관 목록에서 온 것처럼 꾸민 회사들. id 와 이름은 운영 값이다. */
const COMPANIES = [
  { companyId: 31, name: 'CJ제일제당', legalName: '씨제이제일제당(주)' },
  { companyId: 85, name: 'LG CNS', legalName: '(주)엘지씨엔에스' },
  { companyId: 119, name: 'SK쉴더스', legalName: '에스케이쉴더스(주)' },
  { companyId: 261, name: 'GC녹십자', legalName: '(주)녹십자' },
  { companyId: 302, name: '크림', legalName: '크림 주식회사' },
  { companyId: 324, name: '네이버제트', legalName: '네이버제트 주식회사' },
  { companyId: 334, name: '스노우', legalName: '스노우 주식회사' },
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

test('제목의 [회사명] 이 기업관 회사면 회사명보다 먼저 믿는다', () => {
  assert.equal(companyIdOfJob(index, 'SNOW', '[NAVER Z] 백엔드 개발'), 324);
  assert.equal(companyIdOfJob(index, 'SNOW', '[KREAM] 서비스 기획'), 302);
  assert.equal(companyIdOfJob(index, 'SNOW', '[SNOW] 카메라 개발'), 334);
  assert.equal(companyIdOfJob(index, 'LG유플러스', '[LG CNS] 클라우드 엔지니어'), 85);
  assert.equal(companyIdOfJob(index, 'BGF로지스', '[BGF리테일] 영업관리'), 350);
  assert.equal(companyIdOfJob(index, 'CJ', '[CJ제일제당] 식품 마케팅'), 31);
});

test('제목 어디에 있든 대괄호를 앞에서부터 본다', () => {
  assert.equal(companyIdOfJob(index, '고용24', '(사회참여형) [(주)녹십자] 경영·사무'), 261);
  assert.equal(companyIdOfJob(index, 'SNOW', '[신입] [KREAM] 서비스 기획'), 302);
});

test('제목에 기업관 회사가 없으면 회사명으로 찾는다', () => {
  assert.equal(companyIdOfJob(index, 'SNOW', '카메라 개발'), 334);
  assert.equal(companyIdOfJob(index, '에스케이쉴더스 주식회사', '[신입] 보안관제'), 119);
  assert.equal(companyIdOfJob(index, '없는회사', '[없는회사] 채용'), undefined);
});

test('제목의 소괄호는 보지 않는다', () => {
  const withBoryeong = buildCompanyNameIndex([
    ...COMPANIES,
    { companyId: 999, name: '보령', legalName: '(주)보령' },
  ]);
  assert.equal(companyIdOfJob(withBoryeong, 'SK쉴더스', '보안관제 경력직 채용(보령)'), 119);
});

test('이름만으로 찾는다', () => {
  assert.equal(companyIdOfName(index, '(주)비지에프리테일'), 350);
  assert.equal(companyIdOfName(index, 'lg cns'), 85);
  assert.equal(companyIdOfName(index, '없는회사'), undefined);
});

test('표의 공고 회사명이 목록의 이름을 덮어쓴다', () => {
  // `SNOW` 를 이름으로 쓰는 다른 회사가 목록에 있어도 표가 스노우(334)로 정한다.
  const overridden = buildCompanyNameIndex([{ companyId: 999, name: 'SNOW' }]);
  assert.equal(companyIdOfName(overridden, 'SNOW'), 334);
  // 목록이 비어도 표의 이름은 사전에 있다.
  assert.equal(companyIdOfName(buildCompanyNameIndex([]), 'NAVER Z'), 324);
});

test('목록에서 두 회사에 걸리는 이름은 버린다', () => {
  const duplicated = buildCompanyNameIndex([
    { companyId: 901, name: '가나다', legalName: '(주)가나다' },
    { companyId: 902, name: '가나다상사', legalName: '주식회사 가나다' },
    { companyId: 903, name: '가 나 다' },
  ]);
  assert.equal(companyIdOfName(duplicated, '가나다'), undefined);
  assert.equal(companyIdOfName(duplicated, '가나다상사'), 902);
});
