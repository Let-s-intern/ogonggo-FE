import { test } from 'node:test';
import assert from 'node:assert/strict';
import table from './jobCompanyNames.json';
import { jobCompanyNamesOf } from './jobCompanyNames';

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
      const key = name.replace(/\s/g, '');
      const other = owner.get(key);
      assert.ok(other === undefined || other === company.companyId, `${name} (${company.name})`);
      owner.set(key, company.companyId);
    }
  }
});
