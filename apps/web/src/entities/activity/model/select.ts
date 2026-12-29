import type { Activity, ActivityKind } from './types';

/**
 * 모집 중인 전체에서 목록 한 쪽을 고르는 순수 함수. DB 와 목데이터가 같은 규칙을 쓴다.
 * 테스트가 `@/` 별칭 없이 컴파일되므로 상대 경로만 쓴다.
 */
export const ACTIVITY_STATUSES = [
  { value: 'open', label: '접수중' },
  { value: 'closing', label: '마감임박' },
  { value: 'upcoming', label: '접수예정' },
] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number]['value'];

/** 첫 값이 기본 정렬이다. */
export const ACTIVITY_SORTS = [
  { value: 'DEADLINE', label: '마감일순' },
  { value: 'LATEST', label: '최신순' },
] as const;
export type ActivitySort = (typeof ACTIVITY_SORTS)[number]['value'];

/** 오늘부터 이만큼 안에 마감하면 `마감임박` 이다. */
const CLOSING_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 대상 제한이 없는 글은 어떤 응모 대상을 골라도 나온다. */
export const ANYONE = '대상 제한 없음';

export type ActivityFilterKey =
  | 'field'
  | 'period'
  | 'region'
  | 'benefit'
  | 'target'
  | 'reward'
  | 'org';
export type ActivityFilters = Partial<Record<ActivityFilterKey, string>>;

/** 탭마다 보이는 필터와 순서. `전체` 탭은 두 종류의 조건이 달라 필터가 없다. */
export const KIND_FILTERS: Record<ActivityKind, { key: ActivityFilterKey; label: string }[]> = {
  activity: [
    { key: 'field', label: '활동 분야' },
    { key: 'period', label: '활동 기간' },
    { key: 'region', label: '활동 지역' },
    { key: 'benefit', label: '활동 혜택' },
  ],
  contest: [
    { key: 'field', label: '공모 분야' },
    { key: 'target', label: '응모 대상' },
    { key: 'reward', label: '상금 규모' },
    { key: 'org', label: '주최 기관' },
  ],
};

const PERIODS = [
  { value: '1', label: '1개월 이하', min: 0, max: 1 },
  { value: '2-3', label: '2~3개월', min: 2, max: 3 },
  { value: '4-6', label: '4~6개월', min: 4, max: 6 },
  { value: '7', label: '7개월 이상', min: 7, max: Infinity },
];
/** 만원 단위. `max` 는 들어가지 않는다. */
const REWARDS = [
  { value: '0-100', label: '100만원 미만', min: 0, max: 100 },
  { value: '100-500', label: '100만~500만원', min: 100, max: 500 },
  { value: '500-1000', label: '500만~1,000만원', min: 500, max: 1000 },
  { value: '1000', label: '1,000만원 이상', min: 1000, max: Infinity },
];

function dateMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

/** 시작일과 마지막 날을 모두 센 활동 일수. */
export function activityDays({
  activityStart,
  activityEnd,
}: Pick<Activity, 'activityStart' | 'activityEnd'>): number | undefined {
  if (!activityStart || !activityEnd || activityEnd < activityStart) {
    return undefined;
  }
  return Math.round((dateMs(activityEnd) - dateMs(activityStart)) / DAY_MS) + 1;
}

export function monthsOf(days: number): number {
  return Math.max(1, Math.round(days / 30.4));
}

/** 분류는 ` · `, 나머지는 `, ` 로 이어 저장한다(`features/activity-sync/lib/linkareer.ts`). */
export function splitNames(value: string | undefined): string[] {
  return value ? value.split(/ · |, /) : [];
}

function namesFor(activity: Activity, key: ActivityFilterKey): string[] {
  switch (key) {
    case 'field':
      return splitNames(activity.category);
    case 'region':
      return splitNames(activity.region);
    case 'benefit':
      return splitNames(activity.benefits);
    case 'target':
      return splitNames(activity.target);
    case 'org':
      return activity.organizationType ? [activity.organizationType] : [];
    default:
      return [];
  }
}

function matchesFilter(activity: Activity, key: ActivityFilterKey, value: string): boolean {
  if (key === 'period') {
    const range = PERIODS.find((item) => item.value === value);
    const days = activityDays(activity);
    const months = days === undefined ? undefined : monthsOf(days);
    return Boolean(range && months !== undefined && months >= range.min && months <= range.max);
  }
  if (key === 'reward') {
    const range = REWARDS.find((item) => item.value === value);
    const { reward } = activity;
    return Boolean(range && reward !== undefined && reward >= range.min && reward < range.max);
  }
  const names = namesFor(activity, key);
  return names.includes(value) || (key === 'target' && names.includes(ANYONE));
}

function matchesStatus(activity: Activity, status: ActivityStatus, today: string): boolean {
  const upcoming = Boolean(activity.recruitStart && activity.recruitStart > today);
  if (status === 'upcoming') {
    return upcoming;
  }
  if (upcoming) {
    return false;
  }
  return (
    status === 'open' ||
    Boolean(
      activity.recruitEnd && dateMs(activity.recruitEnd) - dateMs(today) <= CLOSING_DAYS * DAY_MS,
    )
  );
}

export interface SelectActivitiesParams {
  kind?: ActivityKind;
  status: ActivityStatus;
  sort: ActivitySort;
  filters?: ActivityFilters;
  keyword?: string;
}

/** 조건에 맞는 것을 정렬해 돌려준다. 마감일이 지난 것은 어떤 조건에서도 빠지고, 없으면 상시 모집이라 맨 뒤다. */
export function selectActivities(
  all: readonly Activity[],
  { kind, status, sort, filters = {}, keyword }: SelectActivitiesParams,
  today: string,
): Activity[] {
  const needle = keyword?.toLowerCase();
  const conditions = Object.entries(filters) as [ActivityFilterKey, string][];
  return all
    .filter(
      (activity) =>
        (!activity.recruitEnd || activity.recruitEnd >= today) &&
        (!kind || activity.kind === kind) &&
        matchesStatus(activity, status, today) &&
        conditions.every(([key, value]) => matchesFilter(activity, key, value)) &&
        (!needle || `${activity.title} ${activity.host}`.toLowerCase().includes(needle)),
    )
    .sort((a, b) => {
      const byDeadline =
        sort === 'DEADLINE' ? (a.recruitEnd ?? '9999').localeCompare(b.recruitEnd ?? '9999') : 0;
      return byDeadline || b.id - a.id;
    });
}

export interface ActivityFilterOption {
  value: string;
  /** 원문 이름이 아니라 화면 문구가 따로 있는 구간 필터에만 있다. */
  label?: string;
}

/**
 * 필터마다 고를 수 있는 값. 기간과 상금은 정해진 구간이고, 나머지는 지금 모집 중인 글에 실제로 있는 이름을 많은
 * 순서로 보인다. 골라도 결과가 없는 선택지가 생기지 않는다.
 */
export function filterOptions(
  all: readonly Activity[],
  kind: ActivityKind,
  key: ActivityFilterKey,
): ActivityFilterOption[] {
  if (key === 'period' || key === 'reward') {
    return (key === 'period' ? PERIODS : REWARDS).map(({ value, label }) => ({ value, label }));
  }
  const counts = new Map<string, number>();
  for (const activity of all) {
    if (activity.kind === kind) {
      for (const name of namesFor(activity, key)) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  counts.delete(ANYONE);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([value]) => ({ value }));
}
