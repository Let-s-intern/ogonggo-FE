import {
  AD_PRODUCT_KIND,
  type SalesRevenue,
  type SalesRevenueOptions,
} from '@/entities/sales-revenue/model/types';
import { type TableColumn, customColumns } from '@/entities/sales-table/model/table';
import type {
  PropertyOption,
  PropertyType,
  SalesTableProperty,
} from '@/entities/sales-table/model/types';

/**
 * 매출 표의 컬럼. 필터·정렬·순서 규칙은 리드 표와 같은 `entities/sales-table/model/table` 이고, 여기는 매출 기록의 고정 칸과
 * 기본 순서만 정한다.
 *
 * 고정 칸은 지우거나 타입을 바꿀 수 없고 숨기기만 된다. 종류·상태의 선택지는 컬럼 메뉴와 선택 창에서 더하고 고친다
 * (`/sales-revenues/options`). 광고상품 행의 금액은 계약의 결제 금액이라 그 행에서만 읽기만 한다. 등록일도 읽기만 한다.
 */

export type RevenueColumn = TableColumn<SalesRevenue>;

/** 늘 맨 앞에 고정되는 행 이름 칸(딜 이름). */
export const TITLE_KEY = 'name';

/** 회사 칸(이 매출이 붙은 리드·고객사 행). 누르면 그 리드·고객사 상세가 뜬다. */
export const LEAD_KEY = 'salesLead';

const choices = (items: readonly { id: string; name: string }[]): PropertyOption[] =>
  items.map((item) => ({ id: item.id, name: item.name }));

export function revenueColumns(
  properties: SalesTableProperty[],
  options: SalesRevenueOptions,
): RevenueColumn[] {
  const column = (
    key: string,
    name: string,
    type: PropertyType,
    editable: boolean,
    value: RevenueColumn['value'],
    items?: PropertyOption[],
  ): RevenueColumn => ({ key, name, type, builtIn: true, editable, value, options: items });
  return [
    column(TITLE_KEY, '이름', 'TEXT', true, (row) => row.name),
    column('kind', '종류', 'SELECT', true, (row) => row.kind, choices(options.kinds)),
    column(LEAD_KEY, '회사', 'TEXT', true, (row) =>
      row.salesLead.name
        ? `${row.salesLead.companyName} ${row.salesLead.name}`
        : row.salesLead.companyName,
    ),
    {
      ...column('amount', '금액', 'NUMBER', true, (row) => row.amount),
      readOnly: (row) => row.kind === AD_PRODUCT_KIND,
      width: 140,
    },
    column('status', '상태', 'SELECT', true, (row) => row.status, choices(options.statuses)),
    column('periodStartDate', '기간 시작일', 'DATE', true, (row) => row.periodStartDate),
    column('periodEndDate', '기간 종료일', 'DATE', true, (row) => row.periodEndDate),
    column('memo', '메모', 'TEXT', true, (row) => row.memo),
    column('createdAt', '등록일', 'DATE', false, (row) => row.createdAt.slice(0, 10)),
    ...customColumns<SalesRevenue>(properties, (row) => row.customFields),
  ];
}

/** 정렬이 없을 때의 순서. 기간 시작일이 늦은 순이고(옛 대시보드와 같다), 시작일이 없으면 뒤, 같으면 최근 등록 순이다. */
export function byPeriodDesc(rows: SalesRevenue[]): SalesRevenue[] {
  return [...rows].sort((a, b) => {
    if (a.periodStartDate !== b.periodStartDate) {
      if (!a.periodStartDate) return 1;
      if (!b.periodStartDate) return -1;
      return b.periodStartDate.localeCompare(a.periodStartDate);
    }
    return b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
  });
}
