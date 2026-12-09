import { salesLeadKindLabel } from '@/entities/sales-lead/model/labels';
import {
  CONTRACT_STATUS_OPTIONS,
  REVENUE_SOURCE_OPTIONS,
  type RevenueContract,
  isManualContract,
  revenueDate,
  revenueMonth,
} from '@/entities/sales-revenue/model/revenueContract';
import { type TableColumn, customColumns } from '@/entities/sales-table/model/table';
import type {
  PropertyOption,
  PropertyType,
  SalesTableProperty,
} from '@/entities/sales-table/model/types';

/**
 * 매출 표(계약 표)의 컬럼. 필터·정렬·순서 규칙은 리드 표와 같은 `entities/sales-table/model/table` 이고, 여기는 계약의 고정 칸과
 * 기본 순서만 정한다.
 *
 * 고정 칸은 지우거나 타입을 바꿀 수 없고 숨기기만 된다. 결제 종류(광고 신청·직접 추가)·회원·매출 월·등록일은 읽기만 한다.
 * 광고 신청 계약은 계약에서 온 칸(계약 이름·회사명·금액·상태·기간·메모)이 그 행에서만 읽기만 하는 회색 칸이고(`readOnly`), 금액·
 * 상태는 계약 상세에서 고친다. 리드 칸과 사용자 속성은 모든 계약에서 고친다.
 */

export type RevenueColumn = TableColumn<RevenueContract>;

/** 늘 맨 앞에 고정되는 행 이름 칸(계약 이름). `열기` 를 누르면 계약 상세로 간다. */
export const TITLE_KEY = 'recruitmentTitle';

/** 리드 칸(이 계약이 붙은 리드·고객사 행). 누르면 그 상세가 뜨고 `바꾸기` 로 고른다. */
export const LEAD_KEY = 'salesLead';

/** 직접 추가 계약에서만 고치는 칸. */
const MANUAL_ONLY = new Set([
  TITLE_KEY,
  'companyName',
  'paymentAmount',
  'status',
  'periodStartDate',
  'periodEndDate',
  'memo',
]);

const notManual = (row: RevenueContract) => !isManualContract(row);

const choices = (items: readonly { id: string; name: string }[]): PropertyOption[] =>
  items.map((item) => ({ id: item.id, name: item.name }));

export function revenueColumns(properties: SalesTableProperty[]): RevenueColumn[] {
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
    readOnly: MANUAL_ONLY.has(key) ? notManual : undefined,
  });
  return [
    column(TITLE_KEY, '계약 이름', 'TEXT', true, (row) => row.recruitmentTitle),
    column(
      'source',
      '결제 종류',
      'SELECT',
      false,
      (row) => row.source,
      choices(REVENUE_SOURCE_OPTIONS),
    ),
    column('companyName', '회사명', 'TEXT', true, (row) => row.companyName),
    column(LEAD_KEY, '리드', 'TEXT', true, (row) =>
      row.salesLead
        ? [row.salesLead.companyName, row.salesLead.name].filter(Boolean).join(' ')
        : null,
    ),
    // 광고 신청 계약의 회원(2026-12-09 사용자). 회원이 없으면 `비회원`, 직접 추가 계약은 비운다.
    column('member', '회원', 'TEXT', false, (row) =>
      isManualContract(row) ? null : (row.member?.displayName ?? '비회원'),
    ),
    {
      ...column('paymentAmount', '결제 금액', 'NUMBER', true, (row) => row.paymentAmount),
      width: 140,
    },
    column('status', '상태', 'SELECT', true, (row) => row.status, choices(CONTRACT_STATUS_OPTIONS)),
    column('periodStartDate', '기간 시작일', 'DATE', true, (row) => row.periodStartDate),
    column('periodEndDate', '기간 종료일', 'DATE', true, (row) => row.periodEndDate),
    { ...column('revenueMonth', '매출 월', 'TEXT', false, revenueMonth), width: 110 },
    column('memo', '메모', 'TEXT', true, (row) => row.memo),
    column('registeredAt', '등록일', 'DATE', false, (row) => row.registeredAt.slice(0, 10)),
    ...customColumns<RevenueContract>(properties, (row) => row.customFields),
  ];
}

/**
 * 리드 롤업 칸. 계약이 붙은 리드·고객사 행의 세일즈 정보를 노션 롤업처럼 읽어 보인다. 세일즈 보드에서 온 칸이라 기본으로
 * 숨기고(`defaultHidden`) 숨기기 메뉴에서 켠다. 읽기만 한다. 세일즈 보드 목록 표의 사용자 속성(`leadProperties`)도
 * `리드 · 이름` 으로 함께 온다. 키는 `lead.` 로 시작해 매출 표의 속성 id 와 겹치지 않는다.
 */
export function leadColumns(leadProperties: SalesTableProperty[]): RevenueColumn[] {
  const column = (
    key: string,
    name: string,
    value: (row: RevenueContract) => string | null,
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
    ...customColumns<RevenueContract>(
      leadProperties,
      (row) => row.salesLead?.customFields ?? {},
    ).map((item): RevenueColumn => ({
      ...item,
      key: `lead.${item.key}`,
      name: `리드 · ${item.name}`,
      builtIn: true,
      editable: false,
      defaultHidden: true,
    })),
  ];
}

/** 정렬이 없을 때의 순서. 매출 날짜가 늦은 순이고(옛 대시보드와 같다), 없으면 뒤, 같으면 최근 등록 순이다. */
export function byRevenueDateDesc(rows: RevenueContract[]): RevenueContract[] {
  return [...rows].sort((a, b) => {
    const left = revenueDate(a);
    const right = revenueDate(b);
    if (left !== right) {
      if (!left) return 1;
      if (!right) return -1;
      return right.localeCompare(left);
    }
    return b.registeredAt.localeCompare(a.registeredAt) || b.id - a.id;
  });
}
