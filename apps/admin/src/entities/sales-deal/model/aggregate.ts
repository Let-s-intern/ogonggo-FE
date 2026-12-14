import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { type SalesDeal, dealAmount, revenueDate, revenueMonth } from './types';

/**
 * 딜 매출 집계(PRD `prd-sales-deal-contract-split.md` 3장). 매출은 모두 딜에 연결한 광고 계약으로 센다.
 *
 * - 매출은 상태가 승인·진행 중·완료이고 `결제 완료` 인 계약의 금액이다. 딜 단계는 보지 않는다.
 * - 미결제 금액은 같은 상태이고 결제 완료가 아닌 계약의 금액이다. 계약이 없는 딜은 매출에도 미결제에도 들지 않는다.
 * - 매출 월은 계약 결제일의 달이다(`revenueMonth`). 결제일이 없는 결제 완료 계약은 어느 달에도 넣지 않고 `결제일 없음` 으로
 *   따로 센다(`undatedRevenue`).
 * - 금액이 없으면 0원으로 센다. 건수에는 든다.
 * - 월별·속성별·회사별·담당자별 합계는 매출(결제 완료)만 센다.
 */

/** 매출·미결제에 드는 계약 상태. 신청·협의 중·반려는 세지 않는다. */
const COUNTED_STATUSES: ReadonlySet<string> = new Set(['APPROVED', 'IN_PROGRESS', 'COMPLETED']);

const counted = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  deal.advertisementContract != null && COUNTED_STATUSES.has(deal.advertisementContract.status);

export const isRevenue = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  counted(deal) && deal.advertisementContract!.paid;

/** 미결제 금액에 드는 딜인지(계약이 승인·진행 중·완료이고 결제 완료가 아님). */
export const isUnpaid = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  counted(deal) && !deal.advertisementContract!.paid;

const amountOf = (deal: SalesDeal) => dealAmount(deal) ?? 0;
const sum = (deals: SalesDeal[]) => deals.reduce((total, deal) => total + amountOf(deal), 0);

/** 막대 하나. `key` 는 묶은 값(월 `YYYY-MM`, 단계 id, 선택지 id, 회사명)이고 빈 값 묶음은 `''` 이다. */
export interface RevenueBucket {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface RevenueSummary {
  /** 매출(계약이 승인·진행 중·완료이고 결제 완료인 딜)의 합계. */
  revenue: number;
  revenueCount: number;
  /** 미결제 금액. */
  unpaid: number;
  unpaidCount: number;
  /** 모든 딜 수. */
  count: number;
}

export function summarize(deals: SalesDeal[]): RevenueSummary {
  const revenue = deals.filter(isRevenue);
  const unpaid = deals.filter(isUnpaid);
  return {
    revenue: sum(revenue),
    revenueCount: revenue.length,
    unpaid: sum(unpaid),
    unpaidCount: unpaid.length,
    count: deals.length,
  };
}

/**
 * 딜이 속한 달(`YYYY-MM`). 매출 날짜(계약 결제일), 없으면 만든 날이다. 목록 탭의 이번 달 요약이 쓴다(2026-12-09 사용자).
 */
export const dealMonth = (deal: Pick<SalesDeal, 'advertisementContract' | 'createdAt'>) =>
  revenueMonth(deal) ?? deal.createdAt.slice(0, 7);

/**
 * 그 달(`YYYY-MM`)에 속한 딜만 센 요약. 매출은 결제일이 그 달인 것만 센다. 결제일이 없는 결제 완료 딜은 만든 달의 딜 수에는
 * 들지만 그 달 매출에는 들지 않는다(`결제일 없음`).
 */
export function summarizeMonth(deals: SalesDeal[], month: string): RevenueSummary {
  const inMonth = deals.filter((deal) => dealMonth(deal) === month);
  const revenue = inMonth.filter((deal) => isRevenue(deal) && revenueMonth(deal) === month);
  return { ...summarize(inMonth), revenue: sum(revenue), revenueCount: revenue.length };
}

/** 결제일이 없는 결제 완료 딜의 합(`결제일 없음`). 월별 매출에는 들지 않는다. */
export function undatedRevenue(deals: SalesDeal[]): { amount: number; count: number } {
  const undated = deals.filter((deal) => isRevenue(deal) && revenueMonth(deal) === null);
  return { amount: sum(undated), count: undated.length };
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
 * 없는 딜(결제일 없음)까지 모두다.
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

/** 금액이 큰 순, 같으면 이름 순. 가로 막대가 쓴다. */
export const byAmountDesc = (buckets: RevenueBucket[]) =>
  [...buckets].sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ko'));

/** 담당자(딜 담당자)별 매출. 담당자가 없는 딜은 `담당자 없음` 에 모인다. 금액이 큰 순이다. */
export function totalsByManager(deals: SalesDeal[]): RevenueBucket[] {
  const names = new Map<string, string>();
  return byAmountDesc(
    group(
      deals,
      (deal) => {
        const key = deal.manager ? String(deal.manager.userId) : '';
        if (deal.manager && !names.has(key)) {
          names.set(key, deal.manager.name ?? `회원 ${deal.manager.userId}`);
        }
        return [key];
      },
      (key) => names.get(key) ?? '담당자 없음',
    ),
  );
}

/** 매출 탭 맨 위 숫자. 이번 달·올해 매출은 매출 월(계약 결제일)이 그 달·그 해인 결제 완료 딜의 합이다. */
export interface RevenueHeadline {
  thisMonth: number;
  thisYear: number;
  /** `deals` 중 결제 완료 건수. 부르는 쪽이 기간을 걸어 넘긴다. */
  paidCount: number;
}

export function revenueHeadline(deals: SalesDeal[], today: string): RevenueHeadline {
  const paid = deals.filter(isRevenue);
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const sumWhere = (match: (at: string) => boolean) =>
    sum(
      paid.filter((deal) => {
        const at = revenueMonth(deal);
        return at !== null && match(at);
      }),
    );
  return {
    thisMonth: sumWhere((at) => at === month),
    thisYear: sumWhere((at) => at.startsWith(year)),
    paidCount: paid.length,
  };
}

/** 결제 완료 딜을 매출 날짜(계약 결제일)가 늦은 순으로. 날짜가 없으면 뒤, 같으면 id 큰 순이다. */
export function paidDealsByDate(deals: SalesDeal[]): SalesDeal[] {
  return deals
    .filter(isRevenue)
    .sort((a, b) => (revenueDate(b) ?? '').localeCompare(revenueDate(a) ?? '') || b.id - a.id);
}

/** 세로 막대 축의 눈금. 가장 큰 값을 덮는 보기 좋은 수(1·2·2.5·5 × 10^n)를 `steps` 칸으로 나눈다. 값이 없으면 `[0]` 이다. */
export function axisTicks(max: number, steps = 4): number[] {
  if (max <= 0) return [0];
  const raw = max / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((value) => value >= raw) ?? raw;
  return Array.from({ length: steps + 1 }, (_, index) => step * index);
}
