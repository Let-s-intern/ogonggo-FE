import {
  ACTIVITY_SORTS,
  ACTIVITY_STATUSES,
  KIND_FILTERS,
  type ActivityFilters,
  type ActivitySort,
  type ActivityStatus,
} from '@/entities/activity/model/select';
import { KIND_LABELS } from '@/entities/activity/model/format';
import type { ActivityKind } from '@/entities/activity/model/types';

/** `/activities` 목록의 URL 쿼리 상태. 규칙은 부트캠프 목록(`widgets/bootcamp-list/lib/query.ts`)과 같다. */
export type ActivityTab = 'all' | ActivityKind;
export const ACTIVITY_TABS: { key: ActivityTab; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'activity', label: KIND_LABELS.activity },
  { key: 'contest', label: KIND_LABELS.contest },
];

export interface ActivityListQuery {
  page: number;
  sort: ActivitySort;
  tab: ActivityTab;
  status: ActivityStatus;
  filters: ActivityFilters;
  q?: string;
}

export type ActivitySearchParams = Record<string, string | string[] | undefined>;

const KEYWORD_MAX_LENGTH = 100;
const DEFAULT_SORT = ACTIVITY_SORTS[0].value;
const DEFAULT_STATUS = ACTIVITY_STATUSES[0].value;

/** 기본값을 뺀 주소 파라미터. 검색 폼의 숨은 칸도 이것으로 채운다. */
export function activityListParams({
  page,
  sort,
  tab,
  status,
  filters,
  q,
}: ActivityListQuery): [string, string][] {
  return [
    ...(tab !== 'all' ? [['tab', tab] as [string, string]] : []),
    ...(status !== DEFAULT_STATUS ? [['status', status] as [string, string]] : []),
    ...Object.entries(filters),
    ...(q ? [['q', q] as [string, string]] : []),
    ...(sort !== DEFAULT_SORT ? [['sort', sort] as [string, string]] : []),
    ...(page > 1 ? [['page', String(page)] as [string, string]] : []),
  ];
}

/** 조건이 바뀌면 1쪽으로 돌아가고, 탭이 바뀌면 그 탭에 없는 필터를 비운다. */
export function buildActivityListHref(
  base: ActivityListQuery,
  overrides: Partial<ActivityListQuery> = {},
): string {
  const next = { ...base, page: 1, ...overrides };
  if (next.tab !== base.tab) {
    next.filters = {};
  }
  const query = new URLSearchParams(activityListParams(next)).toString();
  return query ? `/activities?${query}` : '/activities';
}

/** 주소의 값을 그대로 믿지 않고 아는 값만 통과시킨다. 같은 이름이 되풀이되면 첫 값을 쓴다. */
export function parseActivityListQuery(searchParams: ActivitySearchParams): ActivityListQuery {
  const first = (name: string) => {
    const value = searchParams[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const text = (name: string) => first(name)?.trim().slice(0, KEYWORD_MAX_LENGTH) || undefined;
  const page = Number(first('page'));
  const tab = ACTIVITY_TABS.find(({ key }) => key === first('tab'))?.key ?? 'all';
  const filters: ActivityFilters = {};
  for (const { key } of tab === 'all' ? [] : KIND_FILTERS[tab]) {
    const value = text(key);
    if (value) {
      filters[key] = value;
    }
  }
  return {
    page: Number.isSafeInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    sort: ACTIVITY_SORTS.find(({ value }) => value === first('sort'))?.value ?? DEFAULT_SORT,
    status:
      ACTIVITY_STATUSES.find(({ value }) => value === first('status'))?.value ?? DEFAULT_STATUS,
    tab,
    filters,
    q: text('q'),
  };
}
