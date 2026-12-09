import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import {
  REVENUE_SOURCE_OPTIONS,
  type RevenueContract,
  revenueCompanyName,
  revenueGroupOf,
  revenueMonth,
} from './revenueContract';

/**
 * 계약 기준 매출 집계(PRD `prd-sales-contract-revenue.md` 3장 매출).
 *
 * - 매출은 승인 상태인 광고 신청·직접 추가 계약의 결제 금액이다. 비즈니스 공고 등록 계약은 세지 않는다(목록에 와도 뺀다).
 *   진행 중 금액은 신청·협의 중의 합이다. 반려는 어디에도 세지 않는다.
 * - 매출 월은 `revenueMonth`(직접 추가는 기간 시작일, 광고 신청은 계약 상품의 가장 이른 시작일, 없으면 계약 수정일)다.
 * - 결제 금액이 없으면 0원으로 센다. 건수에는 든다.
 * - 월별·결제 종류별·속성별·회사별 합계는 매출(승인)만 센다.
 */

const COUNTED_SOURCES: readonly string[] = REVENUE_SOURCE_OPTIONS.map((option) => option.id);

/** 매출 화면에서 세는 계약인지(광고 신청·직접 추가). */
export const isCountedSource = (row: Pick<RevenueContract, 'source'>) =>
  COUNTED_SOURCES.includes(row.source);

/** 매출로 세는 계약인지(세는 경로이고 승인). */
export const isRevenue = (row: Pick<RevenueContract, 'source' | 'status'>) =>
  isCountedSource(row) && revenueGroupOf(row.status) === 'REVENUE';

const amountOf = (row: RevenueContract) => row.paymentAmount ?? 0;
const sum = (rows: RevenueContract[]) => rows.reduce((total, row) => total + amountOf(row), 0);

/** 막대 하나. `key` 는 묶은 값(월 `YYYY-MM`, 결제 종류, 선택지 id, 회사명)이고 빈 값 묶음은 `''` 이다. */
export interface RevenueBucket {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface RevenueSummary {
  /** 승인 계약의 합계. */
  revenue: number;
  revenueCount: number;
  /** 신청·협의 중 계약의 합계. */
  pending: number;
  pendingCount: number;
  /** 세는 경로의 모든 상태 건수. */
  count: number;
}

export function summarize(rows: RevenueContract[]): RevenueSummary {
  const counted = rows.filter(isCountedSource);
  const revenue = counted.filter(isRevenue);
  const pending = counted.filter((row) => revenueGroupOf(row.status) === 'PENDING');
  return {
    revenue: sum(revenue),
    revenueCount: revenue.length,
    pending: sum(pending),
    pendingCount: pending.length,
    count: counted.length,
  };
}

/** 매출 계약을 값으로 묶어 더한다. 한 행이 여러 묶음에 들 수 있다(다중 선택). 처음 나온 순서를 지킨다. */
function group(
  rows: RevenueContract[],
  keysOf: (row: RevenueContract) => string[],
  labelOf: (key: string) => string,
): RevenueBucket[] {
  const buckets = new Map<string, RevenueBucket>();
  for (const row of rows) {
    if (!isRevenue(row)) continue;
    for (const key of keysOf(row)) {
      const bucket = buckets.get(key) ?? { key, label: labelOf(key), amount: 0, count: 0 };
      bucket.amount += amountOf(row);
      bucket.count += 1;
      buckets.set(key, bucket);
    }
  }
  return [...buckets.values()];
}

const monthLabel = (month: string) => month.slice(2).replace('-', '.');

/** `YYYY-MM` 에 달을 더한다. */
function addMonths(month: string, count: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export type RevenuePeriod = 'year' | 'last12' | 'all';

export const REVENUE_PERIOD_OPTIONS: { value: RevenuePeriod; label: string }[] = [
  { value: 'year', label: '올해' },
  { value: 'last12', label: '최근 12개월' },
  { value: 'all', label: '전체' },
];

/**
 * 월별 막대에 놓을 달. 매출이 없는 달도 빈 칸으로 둔다. 올해는 1~12월, 최근 12개월은 이번 달까지 12달, 전체는 매출 월이 있는
 * 가장 이른 달부터 가장 늦은 달까지다.
 */
export function periodMonths(
  rows: RevenueContract[],
  period: RevenuePeriod,
  today: string,
): string[] {
  const span = (from: string, to: string) => {
    const months: string[] = [];
    for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month);
    return months;
  };
  if (period === 'year') return span(`${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`);
  if (period === 'last12') return span(addMonths(today.slice(0, 7), -11), today.slice(0, 7));
  const months = rows.flatMap((row) => revenueMonth(row) ?? []);
  if (months.length === 0) return [];
  return span(
    months.reduce((a, b) => (a < b ? a : b)),
    months.reduce((a, b) => (a > b ? a : b)),
  );
}

/** 월별 매출. `months` 의 달마다 막대 하나이고 매출이 없는 달은 0원이다. 라벨은 `26.06`. */
export function monthlyTotals(rows: RevenueContract[], months: string[]): RevenueBucket[] {
  const found = group(
    rows,
    (row) => {
      const month = revenueMonth(row);
      return month ? [month] : [];
    },
    monthLabel,
  );
  return months.map(
    (month) =>
      found.find((bucket) => bucket.key === month) ?? {
        key: month,
        label: monthLabel(month),
        amount: 0,
        count: 0,
      },
  );
}

/** 결제 종류별 매출(광고 신청, 직접 추가 순). 매출이 없는 종류는 빠진다. */
export function totalsBySource(rows: RevenueContract[]): RevenueBucket[] {
  const found = group(
    rows,
    (row) => [row.source],
    (source) => REVENUE_SOURCE_OPTIONS.find((option) => option.id === source)?.name ?? source,
  );
  const rank = (key: string) => REVENUE_SOURCE_OPTIONS.findIndex((option) => option.id === key);
  return found.sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * 선택·다중 선택 사용자 속성의 선택지별 매출. 선택지 순서대로 나오고 매출이 없는 선택지는 빠진다. 값이 없는 행은 맨 뒤
 * `값 없음` 에 모인다. 다중 선택은 고른 선택지마다 한 번씩 센다(합이 전체보다 클 수 있다).
 */
export function totalsByOption(
  rows: RevenueContract[],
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

/**
 * 회사별 매출 상위 `limit` 곳(금액이 큰 순). 회사명은 붙은 리드·고객사 행의 것, 없으면 계약의 것이고, 정규화한 값
 * (`normalizeCompanyName`)으로 묶어 처음 본 표기로 적는다.
 */
export function totalsByCompany(rows: RevenueContract[], limit = 10): RevenueBucket[] {
  const labels = new Map<string, string>();
  return group(
    rows,
    (row) => {
      const name = revenueCompanyName(row) || '회사 없음';
      const key = normalizeCompanyName(name);
      if (!labels.has(key)) labels.set(key, name);
      return [key];
    },
    (key) => labels.get(key) ?? key,
  )
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ko'))
    .slice(0, limit);
}

/** 승인됐지만 결제 금액이 비어 있는 계약 수. 이 계약들은 합계에 0원으로 든다. */
export const missingPaymentCount = (rows: RevenueContract[]) =>
  rows.filter((row) => isRevenue(row) && row.paymentAmount == null).length;

/**
 * 대시보드 기간. 매출 월로 거른다. 올해는 오늘이 속한 해의 1~12월(앞으로 시작할 계약 포함), 최근 12개월은 이번 달까지의
 * 12개월이다. 전체는 매출 월이 없는 행(시작일 없는 직접 추가)까지 모두다.
 */
export function inPeriod(
  rows: RevenueContract[],
  period: RevenuePeriod,
  today: string,
): RevenueContract[] {
  if (period === 'all') return rows;
  const [from, to] =
    period === 'year'
      ? [`${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`]
      : [addMonths(today.slice(0, 7), -11), today.slice(0, 7)];
  return rows.filter((row) => {
    const month = revenueMonth(row);
    return month !== null && month >= from && month <= to;
  });
}
