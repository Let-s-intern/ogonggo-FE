import { isCountedSource, isRevenue } from '@/entities/sales-revenue/model/revenueAggregate';
import {
  type RevenueContract,
  revenueCompanyName,
  revenueDate,
  revenueGroupOf,
} from '@/entities/sales-revenue/model/revenueContract';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import type { BoardLead } from './board';
import type { LeadColumn } from './table';

/**
 * 목록 표의 매출 칸(2026-12-09 사용자). 그 리드·고객사 행에 연결된 광고 계약(저장한 연결, 광고 신청은 회원 연결 포함)을 노션
 * 롤업처럼 읽어 보인다. 매출 표에서 온 칸이라 기본으로 숨기고(`defaultHidden`), 숨기기 메뉴에서 켠다. 읽기만 한다.
 *
 * - 매출 합계·회사 매출 합계는 승인된 광고 신청·직접 추가 계약만, 진행 중 금액은 신청·협의 중인 계약만 더한다(매출 대시보드와
 *   같다). 비즈니스 공고 등록 계약은 세지 않는다.
 * - 회사 매출 합계는 정규화한 회사명(`normalizeCompanyName`)이 같은 행 전부의 합이다. 연결된 행이 없는 계약은 계약의 회사명으로
 *   센다.
 * - 고객사의 `총 결제액` 은 세일즈 보드 규칙(회원 연결된 광고 신청 계약)으로 서버가 세는 다른 숫자다.
 *
 * 백엔드가 없어 매출 계약 목록 전체(`useRevenueContracts`)로 화면이 계산한다. 목록 표는 받은 카드에 화면에서 필터·정렬을 걸어
 * 이 칸으로도 거르고 정렬할 수 있다.
 */

/** 금액 칸. 화면은 `원` 을 붙여 그린다. */
export const REVENUE_MONEY_KEYS = ['revenueTotal', 'revenuePending', 'companyRevenueTotal'];
export const REVENUE_COUNT_KEY = 'revenueCount';
export const REVENUE_LAST_START_KEY = 'revenueLastStart';

interface Rollup {
  revenue: number;
  pending: number;
  count: number;
  lastDate: string | null;
}

export function revenueColumns(contracts: RevenueContract[]): LeadColumn[] {
  const byLead = new Map<number, Rollup>();
  const byCompany = new Map<string, number>();
  for (const contract of contracts) {
    if (!isCountedSource(contract)) continue;
    const amount = contract.paymentAmount ?? 0;
    const company = normalizeCompanyName(revenueCompanyName(contract));
    if (company && isRevenue(contract)) {
      byCompany.set(company, (byCompany.get(company) ?? 0) + amount);
    }
    const leadId = contract.salesLead?.id;
    if (leadId === undefined) continue;
    const rollup = byLead.get(leadId) ?? { revenue: 0, pending: 0, count: 0, lastDate: null };
    rollup.count += 1;
    if (isRevenue(contract)) {
      rollup.revenue += amount;
    } else if (revenueGroupOf(contract.status) === 'PENDING') {
      rollup.pending += amount;
    }
    const date = revenueDate(contract);
    if (date && (!rollup.lastDate || date > rollup.lastDate)) rollup.lastDate = date;
    byLead.set(leadId, rollup);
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
    column(REVENUE_COUNT_KEY, '계약 수', 'NUMBER', (row) => of(row)?.count ?? null),
    column(
      'companyRevenueTotal',
      '회사 매출 합계',
      'NUMBER',
      (row) => byCompany.get(normalizeCompanyName(row.companyName)) ?? null,
    ),
    column(REVENUE_LAST_START_KEY, '마지막 매출일', 'DATE', (row) => of(row)?.lastDate ?? null),
  ];
}
