import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import {
  type SalesDeal,
  type SalesDealOptions,
  isExcludedFromUnpaid,
  revenueMonth,
  statusName,
} from './types';

/**
 * 딜 매출 집계(PRD `prd-sales-deal.md` 2장).
 *
 * - 매출은 `결제 완료` 가 체크된 딜의 결제 금액이다. 상태는 보지 않는다.
 * - 미결제 금액은 체크되지 않은 딜의 결제 금액이다. 미결제에서 빼는 상태(처음에는 Drop·Fail)의 딜은 넣지 않는다.
 * - 매출 월은 결제일, 없으면 딜 기간 시작일의 달이다(`revenueMonth`).
 * - 금액이 없으면 0원으로 센다. 건수에는 든다.
 * - 월별·상태별·속성별·회사별 합계는 매출(결제 완료)만 센다.
 */

export const isRevenue = (deal: Pick<SalesDeal, 'payment'>) => deal.payment.paid;

/** 미결제 금액에 드는 딜인지(결제 완료가 아니고, 빼는 상태가 아님). */
export const isUnpaid = (
  options: SalesDealOptions,
  deal: Pick<SalesDeal, 'payment' | 'statusId'>,
) => !deal.payment.paid && !isExcludedFromUnpaid(options, deal.statusId);

const amountOf = (deal: SalesDeal) => deal.payment.amount ?? 0;
const sum = (deals: SalesDeal[]) => deals.reduce((total, deal) => total + amountOf(deal), 0);

/** 막대 하나. `key` 는 묶은 값(월 `YYYY-MM`, 상태 id, 선택지 id, 회사명)이고 빈 값 묶음은 `''` 이다. */
export interface RevenueBucket {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface RevenueSummary {
  /** 결제 완료 딜의 합계. */
  revenue: number;
  revenueCount: number;
  /** 미결제 금액(빼는 상태 제외). */
  unpaid: number;
  unpaidCount: number;
  /** 모든 딜 수. */
  count: number;
}

export function summarize(deals: SalesDeal[], options: SalesDealOptions): RevenueSummary {
  const revenue = deals.filter(isRevenue);
  const unpaid = deals.filter((deal) => isUnpaid(options, deal));
  return {
    revenue: sum(revenue),
    revenueCount: revenue.length,
    unpaid: sum(unpaid),
    unpaidCount: unpaid.length,
    count: deals.length,
  };
}

/** 매출 딜을 값으로 묶어 더한다. 한 딜이 여러 묶음에 들 수 있다(다중 선택). 처음 나온 순서를 지킨다. */
function group(
  deals: SalesDeal[],
  keysOf: (deal: SalesDeal) => string[],
  labelOf: (key: string) => string,
): RevenueBucket[] {
  const buckets = new Map<string, RevenueBucket>();
  for (const deal of deals) {
    if (!isRevenue(deal)) continue;
    for (const key of keysOf(deal)) {
      const bucket = buckets.get(key) ?? { key, label: labelOf(key), amount: 0, count: 0 };
      bucket.amount += amountOf(deal);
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
export function periodMonths(deals: SalesDeal[], period: RevenuePeriod, today: string): string[] {
  const span = (from: string, to: string) => {
    const months: string[] = [];
    for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month);
    return months;
  };
  if (period === 'year') return span(`${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`);
  if (period === 'last12') return span(addMonths(today.slice(0, 7), -11), today.slice(0, 7));
  const months = deals.flatMap((deal) => revenueMonth(deal) ?? []);
  if (months.length === 0) return [];
  return span(
    months.reduce((a, b) => (a < b ? a : b)),
    months.reduce((a, b) => (a > b ? a : b)),
  );
}

/** 월별 매출. `months` 의 달마다 막대 하나이고 매출이 없는 달은 0원이다. 라벨은 `26.06`. */
export function monthlyTotals(deals: SalesDeal[], months: string[]): RevenueBucket[] {
  const found = group(
    deals,
    (deal) => {
      const month = revenueMonth(deal);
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

/** 상태별 매출. 상태 선택지 순서대로 나오고 매출이 없는 상태는 빠진다. 지운 상태는 맨 뒤다. */
export function totalsByStatus(deals: SalesDeal[], options: SalesDealOptions): RevenueBucket[] {
  const found = group(
    deals,
    (deal) => [deal.statusId],
    (statusId) => statusName(options, statusId),
  );
  const rank = (key: string) => {
    const index = options.statuses.findIndex((option) => option.id === key);
    return index === -1 ? options.statuses.length : index;
  };
  return found.sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * 선택·다중 선택 사용자 속성의 선택지별 매출. 선택지 순서대로 나오고 매출이 없는 선택지는 빠진다. 값이 없는 딜은 맨 뒤
 * `값 없음` 에 모인다. 다중 선택은 고른 선택지마다 한 번씩 센다(합이 전체보다 클 수 있다).
 */
export function totalsByOption(deals: SalesDeal[], property: SalesTableProperty): RevenueBucket[] {
  const found = group(
    deals,
    (deal) => {
      const value = customValue(property, deal.customFields[property.id]);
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
 * 회사별 매출 상위 `limit` 곳(금액이 큰 순). 회사명은 붙은 리드·고객사 행의 것이고, 정규화한 값(`normalizeCompanyName`)으로 묶어
 * 처음 본 표기로 적는다. 같은 회사의 여러 행(담당자)은 한 회사다.
 */
export function totalsByCompany(deals: SalesDeal[], limit = 10): RevenueBucket[] {
  const labels = new Map<string, string>();
  return group(
    deals,
    (deal) => {
      const name = deal.salesLead.companyName || '회사 없음';
      const key = normalizeCompanyName(name);
      if (!labels.has(key)) labels.set(key, name);
      return [key];
    },
    (key) => labels.get(key) ?? key,
  )
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ko'))
    .slice(0, limit);
}

/**
 * 대시보드 기간. 매출 월로 거른다. 올해는 오늘이 속한 해의 1~12월, 최근 12개월은 이번 달까지의 12개월이다. 전체는 매출 월이
 * 없는 딜(결제일·기간 시작일이 모두 없음)까지 모두다.
 */
export function inPeriod(deals: SalesDeal[], period: RevenuePeriod, today: string): SalesDeal[] {
  if (period === 'all') return deals;
  const [from, to] =
    period === 'year'
      ? [`${today.slice(0, 4)}-01`, `${today.slice(0, 4)}-12`]
      : [addMonths(today.slice(0, 7), -11), today.slice(0, 7)];
  return deals.filter((deal) => {
    const month = revenueMonth(deal);
    return month !== null && month >= from && month <= to;
  });
}
