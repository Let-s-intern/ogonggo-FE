import {
  ACTIVITY_CATEGORIES,
  type ActivityCategoryCode,
} from '@/entities/activity/model/categories';

/**
 * `/activities` 목록의 URL 쿼리 상태. 규칙은 부트캠프 목록(`widgets/bootcamp-list/lib/query.ts`)과 같다.
 * 탭은 `전체` 와 분류 하나씩이다.
 */
export type ActivityTab = 'all' | ActivityCategoryCode;
export const ACTIVITY_TABS: { key: ActivityTab; label: string }[] = [
  { key: 'all', label: '전체' },
  ...ACTIVITY_CATEGORIES.map(({ code, label }) => ({ key: code, label })),
];

export const ACTIVITY_SORTS = [
  { value: 'LATEST', label: '최신순' },
  { value: 'DEADLINE', label: '마감순' },
] as const;
export type ActivityListSort = (typeof ACTIVITY_SORTS)[number]['value'];

export interface ActivityListQuery {
  page: number;
  sort: ActivityListSort;
  tab: ActivityTab;
  q?: string;
}

export interface ActivitySearchParams {
  page?: string | string[];
  sort?: string | string[];
  tab?: string | string[];
  q?: string | string[];
}

const KEYWORD_MAX_LENGTH = 100;

/** 기본값은 주소에서 빼고, 탭·정렬·검색어가 바뀌면 1쪽으로 돌아간다. */
export function buildActivityListHref(
  base: ActivityListQuery,
  overrides: Partial<ActivityListQuery> = {},
): string {
  const { page, sort, tab, q } = { ...base, page: 1, ...overrides };
  const params = new URLSearchParams();
  if (page > 1) params.set('page', String(page));
  if (sort !== 'LATEST') params.set('sort', sort);
  if (tab !== 'all') params.set('tab', tab);
  if (q) params.set('q', q);
  const query = params.toString();
  return query ? `/activities?${query}` : '/activities';
}

/** 주소의 값을 그대로 믿지 않고 아는 값만 통과시킨다. 같은 이름이 되풀이되면 첫 값을 쓴다. */
export function parseActivityListQuery(searchParams: ActivitySearchParams): ActivityListQuery {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const page = Number(first(searchParams.page));
  return {
    page: Number.isSafeInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    sort: ACTIVITY_SORTS.find(({ value }) => value === first(searchParams.sort))?.value ?? 'LATEST',
    tab: ACTIVITY_TABS.find(({ key }) => key === first(searchParams.tab))?.key ?? 'all',
    q: first(searchParams.q)?.trim().slice(0, KEYWORD_MAX_LENGTH) || undefined,
  };
}
