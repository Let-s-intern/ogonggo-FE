/**
 * 부트캠프 운영사를 기업관 회사에 잇는 이름 사전. 채용공고는 서버가 이어 `companyId` 를 내려주지만(공고 목록·상세),
 * 부트캠프 응답에는 아직 회사 식별자가 없어 운영사 이름을 기업관 이름·법인명과 견준다. 서버가 부트캠프도 이으면 지운다.
 */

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
 * 기업관 회사 목록 전체의 이름과 법인명으로 사전을 만든다. 같은 이름이 두 회사에 걸리면 어느 쪽인지 알 수 없어 그 이름은 버린다.
 * 서버의 별칭(공고 회사명)은 사용자 API 가 주지 않아 여기에 없다.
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
  return index;
}

/** 이름으로 기업관 회사를 찾는다. */
export function companyIdOfName(index: CompanyNameIndex, name: string): number | undefined {
  return index.get(normalizeCompanyName(name));
}
