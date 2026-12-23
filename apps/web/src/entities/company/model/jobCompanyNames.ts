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

/**
 * 이름 비교용 정규화. `(주)`·`（주）`·`(유)` 같은 괄호 법인 표기(전각 괄호 포함), `㈜`, `주식회사`, `유한회사`, `유한책임회사`,
 * 모든 공백을 지우고 영문은 소문자로 바꾼다.
 */
export function normalizeCompanyName(name: string): string {
  return name
    .replace(/[(（]\s*[주유]\s*[)）]|㈜|주식회사|유한회사|유한책임회사|\s/g, '')
    .toLowerCase();
}

/** 정규화한 이름 → 기업관 회사 id. `buildCompanyNameIndex` 가 만든다. */
export type CompanyNameIndex = ReadonlyMap<string, number>;

/**
 * 공고가 어느 기업관 회사 것인지 찾는 이름 사전을 만든다. 기업관 회사 목록 전체의 이름과 법인명을 넣고, 그 위에 표의
 * `jobCompanyNames` 를 덮어쓴다(표가 이긴다). 목록에서 같은 이름이 두 회사에 걸리면 어느 쪽인지 알 수 없어 그 이름은 버린다.
 */
export function buildCompanyNameIndex(
  companies: { companyId: number; name: string; legalName?: string }[],
): CompanyNameIndex {
  const index = new Map<string, number>();
  const ambiguous = new Set<string>();
  for (const company of companies) {
    for (const name of [company.name, company.legalName]) {
      const key = name ? normalizeCompanyName(name) : '';
      if (!key || ambiguous.has(key)) {
        continue;
      }
      const other = index.get(key);
      if (other !== undefined && other !== company.companyId) {
        index.delete(key);
        ambiguous.add(key);
        continue;
      }
      index.set(key, company.companyId);
    }
  }
  for (const entry of table.companies) {
    for (const name of entry.jobCompanyNames) {
      index.set(normalizeCompanyName(name), entry.companyId);
    }
  }
  return index;
}

/** 이름만으로 기업관 회사를 찾는다. 부트캠프 운영사는 이것으로 찾는다. */
export function companyIdOfName(index: CompanyNameIndex, name: string): number | undefined {
  return index.get(normalizeCompanyName(name));
}

/**
 * 공고가 어느 기업관 회사 것인지 정한다. 제목의 대괄호 `[회사명]` 을 앞에서부터 보고, 사전에 있는 이름이 나오면 그 회사다 —
 * 회사명은 `SNOW` 인데 제목이 `[KREAM] ...` 인 공고는 크림 공고다. 없으면 공고의 회사명으로 찾는다.
 * 소괄호는 보지 않는다. `채용(보령)` 같은 지역 표기가 회사 이름에 걸린다.
 */
export function companyIdOfJob(
  index: CompanyNameIndex,
  companyName: string,
  title: string,
): number | undefined {
  for (const match of title.matchAll(/\[([^\]]+)\]/g)) {
    const companyId = companyIdOfName(index, match[1]!);
    if (companyId !== undefined) {
      return companyId;
    }
  }
  return companyIdOfName(index, companyName);
}
