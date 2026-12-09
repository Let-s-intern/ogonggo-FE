import { isRevenueStatus } from '@/entities/sales-revenue/model/aggregate';
import {
  type SalesRevenue,
  type SalesRevenueOptions,
  revenueCompanyName,
  statusGroupOf,
} from '@/entities/sales-revenue/model/types';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import type { BoardLead } from './board';
import type { LeadColumn } from './table';

/**
 * 목록 표의 매출 칸(2026-12-09 사용자). 그 리드·고객사 행에 붙은 매출 기록을 노션 롤업처럼 읽어 보인다. 매출 표에서 온 칸이라
 * 기본으로 숨기고(`defaultHidden`), 숨기기 메뉴에서 켠다. 읽기만 한다.
 *
 * - 매출 합계·회사 매출 합계는 상태 묶음이 `매출로 셈` 인 기록만, 진행 중 금액은 `진행 중` 인 기록만 더한다(매출 대시보드와 같다).
 * - 회사 매출 합계는 정규화한 회사명(`normalizeCompanyName`)이 같은 행(같은 회사의 다른 담당자, 법인 표기·띄어쓰기만 다른
 *   행) 전부의 합이다. 회원이 연결된 행이 없는 광고상품은 계약의 회사명으로 센다.
 * - 고객사의 `총 결제액` 은 승인된 광고 계약만 세는 다른 숫자다. 이 칸은 광고상품 외 매출까지 센다.
 *
 * 백엔드가 없어 매출 목록 전체(`useSalesRevenues`)로 화면이 계산한다. 목록 표는 받은 카드에 화면에서 필터·정렬을 걸어 이 칸으로도
 * 거르고 정렬할 수 있다.
 */

/** 금액 칸. 화면은 `원` 을 붙여 그린다. */
export const REVENUE_MONEY_KEYS = ['revenueTotal', 'revenuePending', 'companyRevenueTotal'];
export const REVENUE_COUNT_KEY = 'revenueCount';
export const REVENUE_LAST_START_KEY = 'revenueLastStart';

interface Rollup {
  revenue: number;
  pending: number;
  count: number;
  lastStart: string | null;
}

export function revenueColumns(
  revenues: SalesRevenue[],
  options: SalesRevenueOptions,
): LeadColumn[] {
  const byLead = new Map<number, Rollup>();
  const byCompany = new Map<string, number>();
  for (const revenue of revenues) {
    const amount = revenue.amount ?? 0;
    const name = revenueCompanyName(revenue);
    const company = name === null ? null : normalizeCompanyName(name);
    if (company && isRevenueStatus(options, revenue.status)) {
      byCompany.set(company, (byCompany.get(company) ?? 0) + amount);
    }
    if (revenue.salesLeadId === null) continue;
    const rollup = byLead.get(revenue.salesLeadId) ?? {
      revenue: 0,
      pending: 0,
      count: 0,
      lastStart: null,
    };
    rollup.count += 1;
    if (isRevenueStatus(options, revenue.status)) {
      rollup.revenue += amount;
    } else if (statusGroupOf(options, revenue.status) === 'PENDING') {
      rollup.pending += amount;
    }
    if (
      revenue.periodStartDate &&
      (!rollup.lastStart || revenue.periodStartDate > rollup.lastStart)
    ) {
      rollup.lastStart = revenue.periodStartDate;
    }
    byLead.set(revenue.salesLeadId, rollup);
  }

  const column = (
    key: string,
    name: string,
    type: LeadColumn['type'],
    value: (row: BoardLead) => string | number | null,
  ): LeadColumn => ({
    key,
    name,
    type,
    builtIn: true,
    editable: false,
    defaultHidden: true,
    value,
    width: 130,
  });
  const of = (row: BoardLead) => byLead.get(row.id);
  return [
    column('revenueTotal', '매출 합계', 'NUMBER', (row) => of(row)?.revenue ?? null),
    column('revenuePending', '진행 중 금액', 'NUMBER', (row) => of(row)?.pending || null),
    column(REVENUE_COUNT_KEY, '매출 기록 수', 'NUMBER', (row) => of(row)?.count ?? null),
    column(
      'companyRevenueTotal',
      '회사 매출 합계',
      'NUMBER',
      (row) => byCompany.get(normalizeCompanyName(row.companyName)) ?? null,
    ),
    column(
      REVENUE_LAST_START_KEY,
      '마지막 매출 시작일',
      'DATE',
      (row) => of(row)?.lastStart ?? null,
    ),
  ];
}
