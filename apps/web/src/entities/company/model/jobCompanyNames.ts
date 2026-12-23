import table from './jobCompanyNames.json';

/**
 * 기업관 회사와 공고에 적힌 회사명을 잇는 표(`jobCompanyNames.json`)를 읽는다. 기업관 이름은 `네이버` 인데 공고 회사명은
 * `NAVER` 인 회사는 이름으로 찾으면 공고가 비어, 그런 회사만 표에 적어 둔다. 백엔드가 이 매핑을 주기 전까지 쓰는 임시 표다.
 *
 * 표는 회사 id 로 찾는다 — 목록 응답에는 법인등록번호가 없다. 표에 없는 회사는 기업관 이름 하나만 돌려준다.
 * 법인등록번호를 아는데(상세) 표의 것과 다르면 그 id 가 다른 회사를 가리키게 된 것이라 표를 쓰지 않는다.
 */
export function jobCompanyNamesOf(company: {
  companyId: number;
  name: string;
  crno?: string;
}): string[] {
  const entry = table.companies.find((item) => item.companyId === company.companyId);
  if (!entry || (entry.crno && company.crno && entry.crno !== company.crno)) {
    return [company.name];
  }
  return entry.jobCompanyNames;
}
