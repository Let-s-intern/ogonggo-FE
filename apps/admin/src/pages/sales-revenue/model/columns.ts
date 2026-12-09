import {
  AD_PRODUCT_KIND,
  type SalesRevenue,
  type SalesRevenueOptions,
  revenueCompanyName,
} from '@/entities/sales-revenue/model/types';
import { salesLeadKindLabel } from '@/entities/sales-lead/model/labels';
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
 * (`/sales-revenues/options`). 광고상품 행은 승인된 광고 계약에서 읽는 칸(종류·회사·금액·상태·기간)이 그 행에서만 읽기만
 * 하는 회색 칸이다(`readOnly`). 등록일·회원도 읽기만 한다.
 */

export type RevenueColumn = TableColumn<SalesRevenue>;

/** 늘 맨 앞에 고정되는 행 이름 칸(딜 이름). */
export const TITLE_KEY = 'name';

/** 회사 칸(이 매출이 붙은 리드·고객사 행). 누르면 그 리드·고객사 상세가 뜬다. 붙은 행이 없으면 계약의 회사명이다. */
export const LEAD_KEY = 'salesLead';

/** 광고상품 행에서 계약에서 읽어 고칠 수 없는 칸. 회사 칸은 따로 정한다(붙은 행이 없을 때만 읽기만 한다). */
const AD_PRODUCT_READ_ONLY = new Set([
  'kind',
  'amount',
  'status',
  'periodStartDate',
  'periodEndDate',
]);

const isAdProduct = (row: SalesRevenue) => row.kind === AD_PRODUCT_KIND;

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
  ): RevenueColumn => ({
    key,
    name,
    type,
    builtIn: true,
    editable,
    value,
    options: items,
    readOnly: AD_PRODUCT_READ_ONLY.has(key) ? isAdProduct : undefined,
  });
  return [
    column(TITLE_KEY, '이름', 'TEXT', true, (row) => row.name),
    column('kind', '종류', 'SELECT', true, (row) => row.kind, choices(options.kinds)),
    {
      ...column(LEAD_KEY, '회사', 'TEXT', true, (row) =>
        row.salesLead?.name
          ? `${row.salesLead.companyName} ${row.salesLead.name}`
          : revenueCompanyName(row),
      ),
      // 붙은 행이 없으면 계약의 회사명만 보이고 누를 수 없다.
      readOnly: (row) => row.salesLeadId === null,
    },
    // 광고상품의 계약 회원(2026-12-09 사용자). 회원이 없으면 `비회원`, 기타 행은 비운다.
    column('member', '회원', 'TEXT', false, (row) =>
      isAdProduct(row) ? (row.member?.displayName ?? '비회원') : null,
    ),
    { ...column('amount', '금액', 'NUMBER', true, (row) => row.amount), width: 140 },
    column('status', '상태', 'SELECT', true, (row) => row.status, choices(options.statuses)),
    column('periodStartDate', '기간 시작일', 'DATE', true, (row) => row.periodStartDate),
    column('periodEndDate', '기간 종료일', 'DATE', true, (row) => row.periodEndDate),
    column('memo', '메모', 'TEXT', true, (row) => row.memo),
    column('createdAt', '등록일', 'DATE', false, (row) => row.createdAt.slice(0, 10)),
    ...customColumns<SalesRevenue>(properties, (row) => row.customFields),
  ];
}

/**
 * 리드 칸(2026-12-09 사용자). 매출이 붙은 리드·고객사 행의 세일즈 정보를 노션 롤업처럼 읽어 보인다. 세일즈 보드에서 온 칸이라
 * 기본으로 숨기고(`defaultHidden`) 숨기기 메뉴에서 켠다. 읽기만 한다. 세일즈 보드 목록 표의 사용자 속성(`leadProperties`)도
 * `리드 · 이름` 으로 함께 온다. 키는 `lead.` 로 시작해 매출 표의 속성 id 와 겹치지 않는다.
 */
export function leadColumns(leadProperties: SalesTableProperty[]): RevenueColumn[] {
  const column = (
    key: string,
    name: string,
    value: (row: SalesRevenue) => string | null,
  ): RevenueColumn => ({
    key: `lead.${key}`,
    name,
    type: 'TEXT',
    builtIn: true,
    editable: false,
    defaultHidden: true,
    value,
  });
  return [
    column('kind', '리드 구분', (row) =>
      row.salesLead ? salesLeadKindLabel(row.salesLead.kind) : null,
    ),
    column('stage', '리드 단계', (row) => row.salesLead?.stage?.name ?? null),
    column('category', '리드 카테고리', (row) => row.salesLead?.category?.name ?? null),
    column('manager', '리드 담당자', (row) => row.salesLead?.manager?.name ?? null),
    column('title', '리드 직함', (row) => row.salesLead?.title ?? null),
    column('email', '리드 이메일', (row) => row.salesLead?.email ?? null),
    ...customColumns<SalesRevenue>(leadProperties, (row) => row.salesLead?.customFields ?? {}).map(
      (item): RevenueColumn => ({
        ...item,
        key: `lead.${item.key}`,
        name: `리드 · ${item.name}`,
        builtIn: true,
        editable: false,
        defaultHidden: true,
      }),
    ),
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
