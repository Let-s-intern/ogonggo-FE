import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import {
  AD_PRODUCT_KIND,
  type SalesRevenue,
  type SalesRevenueOptions,
  revenueCompanyName,
  statusGroupOf,
} from './types';

/**
 * 매출 집계. 옛 세일즈 대시보드(`sales-dashboard/components/DealsView.tsx` 의 월별 매출)와 같은 규칙이다.
 *
 * - 매출로 세는 상태는 묶음이 `매출로 셈`(`REVENUE`)인 상태다. 시작 값은 옛 `REVENUE_STATUS`(사업 진행 중·광고 완료·보고
 *   완료·완료)와 같다. 월별·종류별·속성별·회사별 합계는 이 상태만 센다.
 * - 월은 기간 시작일의 달이다. 시작일이 없으면 월별에서 빠진다.
 * - 금액이 없으면(광고상품 계약에 결제 금액이 아직 없을 때) 0원으로 센다.
 */

export const isRevenueStatus = (options: SalesRevenueOptions, status: string) =>
  statusGroupOf(options, status) === 'REVENUE';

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
  /** 묶음이 진행 중인 상태의 합계. */
  pending: number;
  pendingCount: number;
  /** 모든 상태의 건수. */
  count: number;
}

export function summarize(rows: SalesRevenue[], options: SalesRevenueOptions): RevenueSummary {
  const revenue = rows.filter((row) => isRevenueStatus(options, row.status));
  const pending = rows.filter((row) => statusGroupOf(options, row.status) === 'PENDING');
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
  options: SalesRevenueOptions,
  keysOf: (row: SalesRevenue) => string[],
  labelOf: (key: string) => string,
): RevenueBucket[] {
  const buckets = new Map<string, RevenueBucket>();
  for (const row of rows) {
    if (!isRevenueStatus(options, row.status)) continue;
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

/**
 * 월별 막대에 놓을 달. 매출이 없는 달도 빈 칸으로 두어 달 사이가 비어 보이지 않게 한다. 올해는 1~12월, 최근 12개월은 이번
 * 달까지 12달, 전체는 기간 시작일이 있는 가장 이른 달부터 가장 늦은 달까지다.
 */
export function periodMonths(rows: SalesRevenue[], period: RevenuePeriod, today: string): string[] {
  const span = (from: string, to: string) => {
    const months: string[] = [];
    for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month);
    return months;
  };
  if (period === 'year') return span(`${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`);
  if (period === 'last12') return span(addMonths(today.slice(0, 7), -11), today.slice(0, 7));
  const starts = rows.flatMap((row) =>
    row.periodStartDate ? [row.periodStartDate.slice(0, 7)] : [],
  );
  if (starts.length === 0) return [];
  return span(
    starts.reduce((a, b) => (a < b ? a : b)),
    starts.reduce((a, b) => (a > b ? a : b)),
  );
}

/** 월별 매출(기간 시작월). `months` 의 달마다 막대 하나이고 매출이 없는 달은 0원이다. 라벨은 `26.06`. */
export function monthlyTotals(
  rows: SalesRevenue[],
  options: SalesRevenueOptions,
  months: string[],
): RevenueBucket[] {
  const found = group(
    rows,
    options,
    (row) => (row.periodStartDate ? [row.periodStartDate.slice(0, 7)] : []),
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

/** 종류별 매출. 종류 선택지 순서대로 나오고 매출이 없는 종류는 빠진다. */
export function totalsByKind(rows: SalesRevenue[], options: SalesRevenueOptions): RevenueBucket[] {
  const found = group(
    rows,
    options,
    (row) => [row.kind],
    (kind) => options.kinds.find((option) => option.id === kind)?.name ?? kind,
  );
  const rank = (key: string) => {
    const index = options.kinds.findIndex((option) => option.id === key);
    return index === -1 ? options.kinds.length : index;
  };
  return found.sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * 선택·다중 선택 사용자 속성의 선택지별 매출. 선택지 순서대로 나오고 매출이 없는 선택지는 빠진다. 값이 없는 행은 맨 뒤
 * `값 없음` 에 모인다. 다중 선택은 고른 선택지마다 한 번씩 센다(합이 전체보다 클 수 있다).
 */
export function totalsByOption(
  rows: SalesRevenue[],
  options: SalesRevenueOptions,
  property: SalesTableProperty,
): RevenueBucket[] {
  const found = group(
    rows,
    options,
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
 * 회사별 매출 상위 `limit` 곳(금액이 큰 순). 회사명은 정규화한 값(`normalizeCompanyName`, 법인 표기·공백·대소문자 무시)으로
 * 묶고 처음 본 표기로 적는다. 같은 회사의 여러 행(담당자)과 `(주)롯데컬처웍스`·`롯데 컬처웍스` 가 한 회사다. 붙은 행이 없는
 * 광고상품은 계약의 회사명이다. 광고상품 행은 계약당 하나라 한 계약은 한 번만 센다.
 */
export function totalsByCompany(
  rows: SalesRevenue[],
  options: SalesRevenueOptions,
  limit = 10,
): RevenueBucket[] {
  const labels = new Map<string, string>();
  return group(
    rows,
    options,
    (row) => {
      const name = revenueCompanyName(row) ?? '회사 없음';
      const key = normalizeCompanyName(name);
      if (!labels.has(key)) labels.set(key, name);
      return [key];
    },
    (key) => labels.get(key) ?? key,
  )
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ko'))
    .slice(0, limit);
}

/** 승인됐지만 결제 금액이 비어 있는 계약 수(광고상품 행의 계약 id 로 센다). 이 계약들은 합계에 0원으로 든다. */
export const missingPaymentCount = (rows: SalesRevenue[]) =>
  new Set(
    rows.flatMap((row) =>
      row.kind === AD_PRODUCT_KIND && row.advertisementContract?.paymentAmount == null
        ? (row.advertisementContractId ?? [])
        : [],
    ),
  ).size;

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
