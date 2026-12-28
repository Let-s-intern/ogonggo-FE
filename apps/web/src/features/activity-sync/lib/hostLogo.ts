/** 법인 표기·괄호·공백을 뺀 이름. `(주)여기어때컴퍼니` 와 `여기어때컴퍼니` 를 같게 본다. */
export function normalizeHost(name: string): string {
  return name
    .replace(/㈜|주식회사|\([^)]*\)/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/** 법인명과 오공고의 회사명이 다른 곳. 키는 `normalizeHost` 를 거친 이름이다. */
const ALIASES: Record<string, string> = {
  여기어때컴퍼니: '여기어때',
  대한상공회의소서울기술교육센터: '대한상공회의소',
};

/** 주최 칸에서 로고를 찾아볼 이름들. `주최/주관` 처럼 여럿이면 앞의 것이 먼저다. */
export function hostNames(host: string): string[] {
  const names = host
    .split(/[/,|]/)
    .map((name) => {
      const plain = name
        .replace(/㈜|주식회사|\([^)]*\)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return ALIASES[normalizeHost(plain)] ?? plain;
    })
    // 목록 API 의 검색어가 2~100자다.
    .filter((name) => name.length >= 2 && name.length <= 100);
  return [...new Set(names)];
}

/** 이름이 정확히 같은 회사의 로고만 고른다. 비슷한 이름은 다른 회사일 수 있어 쓰지 않는다. */
export function pickLogo(
  name: string,
  companies: { companyName: string; logoUrl?: string | null }[],
): string | undefined {
  const target = normalizeHost(name);
  return (
    companies.find(
      ({ companyName, logoUrl }) =>
        logoUrl?.startsWith('https://') && normalizeHost(companyName) === target,
    )?.logoUrl ?? undefined
  );
}
