/**
 * 기능 플래그 화면을 영역별로 묶는 규칙(2026-12-01 PRD F3).
 *
 * 그룹은 백엔드에 칼럼을 두지 않고 key 접두사로 프론트에서 정한다 — 플래그는 몇 개뿐이고, 그룹은 운영자가 보기 편하게
 * 하려는 표시일 뿐 동작과 상관이 없어 스키마를 바꿀 이유가 없다. 새 영역의 플래그를 넣을 때 여기 한 줄을 더한다.
 *
 * 규칙에 맞지 않는 key 는 `기타` 로 떨어진다. 그래서 여기를 고치지 않고 플래그를 넣어도 화면에서 사라지지 않는다.
 */
export interface FeatureFlagGroupRule {
  /** 그룹을 구분하는 값. React key 로도 쓴다. */
  id: string;
  /** 화면에 보이는 그룹 제목. */
  title: string;
  /** 이 그룹에 넣을 key 접두사. 하나라도 맞으면 이 그룹이다. */
  prefixes: readonly string[];
}

/** 화면에 보이는 순서대로다. 위에서부터 처음 맞는 규칙의 그룹에 들어간다. */
export const FEATURE_FLAG_GROUP_RULES: readonly FeatureFlagGroupRule[] = [
  { id: 'job-card', title: '공고 목록·카드', prefixes: ['job_card_'] },
  { id: 'ad-report', title: '광고 리포트', prefixes: ['ad_report_'] },
  { id: 'report-sale', title: '리포트 판매', prefixes: ['industry_trend_report_'] },
  { id: 'company-hall', title: '기업관', prefixes: ['company_hall'] },
];

const OTHER_GROUP = { id: 'other', title: '기타' } as const;

export interface FeatureFlagGroup<T> {
  id: string;
  title: string;
  items: T[];
}

/**
 * 플래그를 그룹으로 나눈다. 그룹 순서는 `FEATURE_FLAG_GROUP_RULES` 순서 + 맨 끝 `기타`, 그룹 안 순서는 받은 순서
 * (API 가 key 순으로 준다) 그대로다. 비어 있는 그룹은 돌려주지 않는다.
 */
export function groupFeatureFlags<T extends { key: string }>(
  flags: readonly T[],
): FeatureFlagGroup<T>[] {
  const groups: FeatureFlagGroup<T>[] = [
    ...FEATURE_FLAG_GROUP_RULES.map((rule) => ({
      id: rule.id,
      title: rule.title,
      items: [] as T[],
    })),
    { ...OTHER_GROUP, items: [] },
  ];
  for (const flag of flags) {
    const index = FEATURE_FLAG_GROUP_RULES.findIndex((rule) =>
      rule.prefixes.some((prefix) => flag.key.startsWith(prefix)),
    );
    // 규칙에 없으면 마지막 칸(`기타`)이다.
    groups[index === -1 ? groups.length - 1 : index]!.items.push(flag);
  }
  return groups.filter((group) => group.items.length > 0);
}
