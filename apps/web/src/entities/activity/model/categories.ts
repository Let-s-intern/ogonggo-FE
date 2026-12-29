/**
 * 대외활동의 분류. 공모전은 모두 `contest` 다. `source` 는 링커리어의 분류 이름이고, 위에서부터 먼저 맞는 것 하나로 정한다. 교육 과정은 분류가
 * 과목 이름이라 글 종류로 가른다(`features/activity-sync/lib/linkareer.ts`).
 */
export const ACTIVITY_CATEGORIES = [
  { code: 'supporters', label: '서포터즈·기자단', source: ['서포터즈', '기자단'] },
  { code: 'marketer', label: '마케터', source: ['마케터'] },
  { code: 'volunteer', label: '봉사단', source: ['봉사단-국내', '봉사단-해외'] },
  { code: 'panel', label: '체험단', source: ['체험단'] },
  { code: 'lecture', label: '멘토링·강연', source: ['멘토링', '강연'] },
  { code: 'education', label: '교육', source: [] },
  { code: 'etc', label: '기타', source: [] },
] as const satisfies readonly { code: string; label: string; source: readonly string[] }[];

export type ActivityCategoryCode = (typeof ACTIVITY_CATEGORIES)[number]['code'] | 'contest';

export function categoryCodeOf(names: readonly string[]): ActivityCategoryCode {
  return (
    ACTIVITY_CATEGORIES.find(({ source }) =>
      (source as readonly string[]).some((name) => names.includes(name)),
    )?.code ?? 'etc'
  );
}
