import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import { SALES_REVENUE_KIND_OPTIONS, type SalesRevenue, type SalesRevenueStatus } from './types';

/**
 * 매출 집계. 옛 세일즈 대시보드(`sales-dashboard/components/DealsView.tsx` 의 월별 매출)와 같은 규칙이다.
 *
 * - 매출로 세는 상태는 사업 진행 중·광고 완료·보고 완료·완료다(`REVENUE_STATUS`). 월별·종류별·속성별·회사별 합계는 이
 *   상태만 센다.
 * - 월은 기간 시작일의 달이다. 시작일이 없으면 월별에서 빠진다.
 * - 금액이 없으면(광고상품 계약에 결제 금액이 아직 없을 때) 0원으로 센다.
 */

const REVENUE_STATUSES: readonly SalesRevenueStatus[] = [
  'IN_PROGRESS',
  'AD_DONE',
  'REPORT_DONE',
  'DONE',
];
/** 아직 매출이 아닌 진행 중 딜(시작 전·논의 진행 중). */
const PENDING_STATUSES: readonly SalesRevenueStatus[] = ['NOT_STARTED', 'DISCUSSING'];

export const isRevenueStatus = (status: SalesRevenueStatus) => REVENUE_STATUSES.includes(status);

const amountOf = (row: SalesRevenue) => row.amount ?? 0;
const sum = (rows: SalesRevenue[]) => rows.reduce((total, row) => total + amountOf(row), 0);

/** 막대 하나. `key` 는 묶은 값(월 `YYYY-MM`, 종류, 선택지 id, 회사명)이고 빈 값 묶음은 `''` 이다. */
export interface RevenueBucket {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface RevenueSummary {
  /** 매출 상태의 합계. */
  revenue: number;
  revenueCount: number;
  /** 시작 전·논의 진행 중의 합계. */
  pending: number;
  pendingCount: number;
  /** 모든 상태의 건수. */
  count: number;
}

export function summarize(rows: SalesRevenue[]): RevenueSummary {
  const revenue = rows.filter((row) => isRevenueStatus(row.status));
  const pending = rows.filter((row) => PENDING_STATUSES.includes(row.status));
  return {
    revenue: sum(revenue),
    revenueCount: revenue.length,
    pending: sum(pending),
    pendingCount: pending.length,
    count: rows.length,
  };
}

/** 값으로 묶어 더한다. 한 행이 여러 묶음에 들 수 있다(다중 선택). 처음 나온 순서를 지킨다. */
function group(
  rows: SalesRevenue[],
  keysOf: (row: SalesRevenue) => string[],
  labelOf: (key: string) => string,
): RevenueBucket[] {
  const buckets = new Map<string, RevenueBucket>();
  for (const row of rows) {
    if (!isRevenueStatus(row.status)) continue;
    for (const key of keysOf(row)) {
      const bucket = buckets.get(key) ?? { key, label: labelOf(key), amount: 0, count: 0 };
      bucket.amount += amountOf(row);
      bucket.count += 1;
      buckets.set(key, bucket);
    }
  }
  return [...buckets.values()];
}

/** 월별 매출(기간 시작월, 오래된 달부터). 라벨은 `26.06`. */
export function monthlyTotals(rows: SalesRevenue[]): RevenueBucket[] {
  return group(
    rows,
    (row) => (row.periodStartDate ? [row.periodStartDate.slice(0, 7)] : []),
    (month) => month.slice(2).replace('-', '.'),
  ).sort((a, b) => a.key.localeCompare(b.key));
}

/** 종류별 매출. 두 종류가 늘 이 순서로 나온다(없으면 0원). */
export function totalsByKind(rows: SalesRevenue[]): RevenueBucket[] {
  const found = group(
    rows,
    (row) => [row.kind],
    (kind) => kind,
  );
  return SALES_REVENUE_KIND_OPTIONS.map((option) => ({
    key: option.value,
    label: option.label,
    amount: found.find((bucket) => bucket.key === option.value)?.amount ?? 0,
    count: found.find((bucket) => bucket.key === option.value)?.count ?? 0,
  }));
}

/**
 * 선택·다중 선택 사용자 속성의 선택지별 매출. 선택지 순서대로 나오고 매출이 없는 선택지는 빠진다. 값이 없는 행은 맨 뒤
 * `값 없음` 에 모인다. 다중 선택은 고른 선택지마다 한 번씩 센다(합이 전체보다 클 수 있다).
 */
export function totalsByOption(
  rows: SalesRevenue[],
  property: SalesTableProperty,
): RevenueBucket[] {
  const found = group(
    rows,
    (row) => {
      const value = customValue(property, row.customFields[property.id]);
      if (Array.isArray(value)) return value;
      return typeof value === 'string' ? [value] : [''];
    },
    (id) => property.options.find((option) => option.id === id)?.name ?? '값 없음',
  );
  const rank = (key: string) =>
    key === ''
      ? property.options.length
      : property.options.findIndex((option) => option.id === key);
  return found.sort((a, b) => rank(a.key) - rank(b.key));
}

/** 회사별 매출 상위 `limit` 곳(금액이 큰 순). 같은 회사명의 여러 행(담당자)은 한 회사로 묶는다. */
export function totalsByCompany(rows: SalesRevenue[], limit = 10): RevenueBucket[] {
  return group(
    rows,
    (row) => [row.salesLead.companyName],
    (companyName) => companyName,
  )
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ko'))
    .slice(0, limit);
}

export type RevenuePeriod = 'year' | 'last12' | 'all';

export const REVENUE_PERIOD_OPTIONS: { value: RevenuePeriod; label: string }[] = [
  { value: 'year', label: '올해' },
  { value: 'last12', label: '최근 12개월' },
  { value: 'all', label: '전체' },
];

/**
 * 대시보드 기간. 기간 시작일의 달로 거른다. 올해는 오늘이 속한 해의 1~12월(앞으로 시작할 기록 포함), 최근 12개월은
 * 이번 달까지의 12개월이다. 전체는 시작일이 없는 행까지 모두다.
 */
export function inPeriod(
  rows: SalesRevenue[],
  period: RevenuePeriod,
  today: string,
): SalesRevenue[] {
  if (period === 'all') return rows;
  const year = today.slice(0, 4);
  const total = Number(year) * 12 + Number(today.slice(5, 7)) - 1 - 11;
  const [from, to] =
    period === 'year'
      ? [`${year}-01`, `${year}-12`]
      : [
          `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`,
          today.slice(0, 7),
        ];
  return rows.filter((row) => {
    const start = row.periodStartDate?.slice(0, 7);
    return start !== undefined && start >= from && start <= to;
  });
}
