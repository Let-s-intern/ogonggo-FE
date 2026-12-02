/**
 * 법인 표기. 백엔드 `CompanyIdentity.CORPORATE_MARKS`
 * (`ogonggo-core/.../companyname/domain/CompanyIdentity.kt`)의 정규식을 그대로 옮겼다. 바꾸려면 백엔드와 함께 바꾼다.
 */
const CORPORATE_MARKS = /\(주\)|㈜|주식회사|\(유\)|유한회사|\(사\)|사단법인|재단법인/g;

/**
 * 같은 회사인지 가르는 값. 백엔드 `CompanyIdentity.normalizeCompanyName` 과 같은 규칙이다 — 법인 표기를 지우고, 공백을
 * 모두 없애고, 소문자로 바꾼다. 목록 정렬·중복 확인·회사명 자동완성이 모두 이 값으로 같은 회사를 판단한다.
 */
export function normalizeCompanyName(value: string): string {
  return value.replace(CORPORATE_MARKS, '').replace(/\s/g, '').toLowerCase();
}

/** 서버 조회에 넘기는 글자 수. 공백이 어디 있든 같은 회사의 다른 표기를 함께 가져오려고 짧게 자른다. */
const SEARCH_KEYWORD_LENGTH = 2;

/**
 * 서버 `keyword` 조회에 넘길 글자. 서버는 회사명에 입력한 글자가 그대로 들어 있는지만 본다. 그래서 `롯데컬처웍스` 로
 * 찾으면 `롯데 컬처웍스` 가 빠진다. 법인 표기를 지우고 첫 낱말의 앞 두 글자만 보내 표기가 다른 같은 회사까지 넓게
 * 가져오고, 정확한 판단은 받은 뒤 `normalizeCompanyName` 으로 한다. 비면 빈 문자열이다.
 */
export function companySearchKeyword(value: string): string {
  const firstWord = value.replace(CORPORATE_MARKS, '').trim().split(/\s+/)[0] ?? '';
  return firstWord.slice(0, SEARCH_KEYWORD_LENGTH);
}
