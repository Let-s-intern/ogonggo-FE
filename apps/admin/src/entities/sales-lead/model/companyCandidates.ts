import { normalizeCompanyName } from '@/shared/lib/companyName';

/** 회사명 자동완성 후보 한 개. 같은 회사로 묶인 행들의 대표 표기와 행 수다. */
export interface CompanyCandidate {
  name: string;
  count: number;
}

/** 한 번에 보이는 후보 수. */
const MAX_CANDIDATES = 8;

/**
 * 리드·고객사 행의 회사명을 같은 회사끼리 묶어 후보로 만든다. 묶는 기준은 `normalizeCompanyName`(목록 정렬과 같다)이다.
 *
 * 대표 표기는 그 회사의 행들에서 가장 많이 적힌 표기이고, 같으면 먼저 나온 것이다. 입력한 글자가 회사명 안에
 * 들어 있는 회사만 남기고(법인 표기·공백은 무시), 입력으로 시작하는 회사를 앞에 둔다.
 */
export function companyCandidates(names: string[], typed: string): CompanyCandidate[] {
  const typedKey = normalizeCompanyName(typed);
  if (typedKey === '') return [];

  const groups = new Map<string, { spellings: Map<string, number>; count: number }>();
  for (const raw of names) {
    const name = raw.trim();
    const key = normalizeCompanyName(name);
    if (name === '' || !key.includes(typedKey)) continue;
    const group = groups.get(key) ?? { spellings: new Map(), count: 0 };
    group.count += 1;
    group.spellings.set(name, (group.spellings.get(name) ?? 0) + 1);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      // Map 은 넣은 순서를 지키고 정렬은 안정이라, 표기 횟수가 같으면 먼저 나온 표기가 남는다.
      const [name = key] = [...group.spellings.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
      return { key, name, count: group.count };
    })
    .sort(
      (a, b) =>
        Number(b.key.startsWith(typedKey)) - Number(a.key.startsWith(typedKey)) ||
        a.key.localeCompare(b.key, 'ko'),
    )
    .slice(0, MAX_CANDIDATES)
    .map(({ name, count }) => ({ name, count }));
}
