import { isRevenue, isUnpaid } from '@/entities/sales-deal/model/aggregate';
import { sortBoardDeals } from '@/entities/sales-deal/model/board';
import {
  type SalesDeal,
  type SalesDealOptions,
  revenueDate,
} from '@/entities/sales-deal/model/types';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import type { BoardLead } from '@/entities/sales-board/model/board';
import type { LeadColumn } from './table';

/**
 * 목록 표의 매출 칸(2026-12-09 사용자). 그 리드·고객사 행에 붙은 딜을 노션 롤업처럼 읽어 보인다. 매출 탭에서 온 칸이라 기본으로
 * 숨기고(`defaultHidden`), 숨기기 메뉴에서 켠다. 읽기만 한다.
 *
 * - 총 결제 금액·회사 매출 합계는 결제 완료 딜만, 미결제 금액은 결제 완료가 아니고 미결제에서 빼는 단계도 아닌 딜만 더한다(매출
 *   대시보드와 같다, PRD `prd-sales-deal.md` 2장). 총 결제 금액은 예전 `매출 합계` 칸이다(키 `revenueTotal` 그대로라 저장한 뷰가
 *   이어진다).
 * - 진행했던 딜은 결제 완료 딜, 진행 중인 딜은 미결제 금액과 같은 딜(결제 완료가 아니고 Drop·Fail 처럼 미결제에서 빼는 단계도
 *   아님)이다(2026-12-09 사용자, PRD `prd-sales-deal-board.md` 9). 칸 값은 건수라 필터·정렬은 건수로 걸고, 화면에는 딜 이름
 *   목록을 함께 그린다(`dealsOf`). 0건이면 빈 칸이다.
 * - 회사 매출 합계는 정규화한 회사명(`normalizeCompanyName`)이 같은 행(같은 회사의 다른 담당자) 전부의 합이다.
 * - 마지막 매출일은 결제 완료 딜의 매출 날짜(결제일, 없으면 기간 시작일) 중 가장 늦은 날이다.
 * - 고객사의 `총 결제액` 은 세일즈 보드 규칙(회원 연결된 광고 신청 계약)으로 서버가 세는 다른 숫자다.
 *
 * 백엔드가 없어 딜 목록 전체(`useSalesDeals`)로 화면이 계산한다. 목록 표는 받은 카드에 화면에서 필터·정렬을 걸어 이 칸으로도
 * 거르고 정렬할 수 있다.
 */

/** 금액 칸. 화면은 `원` 을 붙여 그린다. */
export const REVENUE_MONEY_KEYS = ['revenueTotal', 'revenueUnpaid', 'companyRevenueTotal'];
export const REVENUE_COUNT_KEY = 'dealCount';
export const REVENUE_LAST_DATE_KEY = 'revenueLastDate';
/** 딜 이름 목록을 함께 그리는 건수 칸. */
export const PAID_DEALS_KEY = 'paidDeals';
export const ACTIVE_DEALS_KEY = 'activeDeals';

interface Rollup {
  revenue: number;
  unpaid: number;
  count: number;
  lastDate: string | null;
  paid: SalesDeal[];
  active: SalesDeal[];
}

/** 리드 행마다 붙은 딜을 묶은 값과 회사별 매출. 칸 값과 화면의 딜 이름 목록이 같이 읽는다. */
export interface DealRollups {
  byLead: Map<number, Rollup>;
  byCompany: Map<string, number>;
}

/** 진행했던·진행 중인 딜 칸의 딜(기간 시작일이 늦은 순). 그 밖의 칸이면 빈 목록이다. */
export function dealsOf(rollups: DealRollups, row: { id: number }, key: string): SalesDeal[] {
  const rollup = rollups.byLead.get(row.id);
  if (!rollup) return [];
  if (key === PAID_DEALS_KEY) return sortBoardDeals(rollup.paid);
  if (key === ACTIVE_DEALS_KEY) return sortBoardDeals(rollup.active);
  return [];
}

export function rollupDeals(deals: SalesDeal[], options: SalesDealOptions): DealRollups {
  const byLead = new Map<number, Rollup>();
  const byCompany = new Map<string, number>();
  for (const deal of deals) {
    const amount = deal.payment.amount ?? 0;
    const company = normalizeCompanyName(deal.salesLead.companyName);
    if (company && isRevenue(deal)) {
      byCompany.set(company, (byCompany.get(company) ?? 0) + amount);
    }
    const rollup = byLead.get(deal.salesLeadId) ?? {
      revenue: 0,
      unpaid: 0,
      count: 0,
      lastDate: null,
      paid: [],
      active: [],
    };
    rollup.count += 1;
    if (isRevenue(deal)) {
      rollup.revenue += amount;
      rollup.paid.push(deal);
      const date = revenueDate(deal);
      if (date && (!rollup.lastDate || date > rollup.lastDate)) rollup.lastDate = date;
    } else if (isUnpaid(options, deal)) {
      rollup.unpaid += amount;
      rollup.active.push(deal);
    }
    byLead.set(deal.salesLeadId, rollup);
  }
  return { byLead, byCompany };
}

export function revenueColumns({ byLead, byCompany }: DealRollups): LeadColumn[] {
  const column = (
    key: string,
    name: string,
    type: LeadColumn['type'],
    value: (row: BoardLead) => string | number | null,
    width = 130,
  ): LeadColumn => ({
    key,
    name,
    type,
    builtIn: true,
    editable: false,
    defaultHidden: true,
    value,
    width,
  });
  const of = (row: BoardLead) => byLead.get(row.id);
  return [
    column('revenueTotal', '총 결제 금액', 'NUMBER', (row) => of(row)?.revenue ?? null),
    column(PAID_DEALS_KEY, '진행했던 딜', 'NUMBER', (row) => of(row)?.paid.length || null, 220),
    column(
      ACTIVE_DEALS_KEY,
      '진행 중인 딜',
      'NUMBER',
      (row) => of(row)?.active.length || null,
      220,
    ),
    column('revenueUnpaid', '미결제 금액', 'NUMBER', (row) => of(row)?.unpaid || null),
    column(REVENUE_COUNT_KEY, '딜 수', 'NUMBER', (row) => of(row)?.count ?? null),
    column(
      'companyRevenueTotal',
      '회사 매출 합계',
      'NUMBER',
      (row) => byCompany.get(normalizeCompanyName(row.companyName)) ?? null,
    ),
    column(REVENUE_LAST_DATE_KEY, '마지막 매출일', 'DATE', (row) => of(row)?.lastDate ?? null),
  ];
}
