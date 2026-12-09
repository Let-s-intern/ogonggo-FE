import { salesLeadKindLabel } from '@/entities/sales-lead/model/labels';
import {
  type SalesDeal,
  type SalesDealOptions,
  revenueDate,
} from '@/entities/sales-deal/model/types';
import { type TableColumn, customColumns } from '@/entities/sales-table/model/table';
import type {
  PropertyOption,
  PropertyType,
  SalesTableProperty,
} from '@/entities/sales-table/model/types';

/**
 * 딜 표의 컬럼. 필터·정렬·순서 규칙은 리드 표와 같은 `entities/sales-table/model/table` 이고, 여기는 딜의 고정 칸과 기본 순서만
 * 정한다(PRD `prd-sales-deal.md` 3장).
 *
 * 고정 칸(딜 이름, 리드, 상태, 기간, 담당자, 결제 금액·결제 완료·결제일, 메모, 옛 딜 id)은 지우거나 타입을 바꿀 수 없고 숨기기만
 * 된다. 상태 선택지는 컬럼 메뉴와 선택 창에서 더하고 고친다(`/sales-deals/options`). 옛 딜 id 는 가져오기용이라 기본으로 숨기고
 * 읽기만 한다.
 */

export type DealColumn = TableColumn<SalesDeal>;

/** 늘 맨 앞에 고정되는 행 이름 칸(딜 이름). */
export const TITLE_KEY = 'name';

/** 리드 칸(이 딜이 붙은 리드·고객사 행). 누르면 그 상세가 뜨고 `바꾸기` 로 고른다. */
export const LEAD_KEY = 'salesLead';

const choices = (items: readonly { id: string; name: string }[]): PropertyOption[] =>
  items.map((item) => ({ id: item.id, name: item.name }));

export function dealColumns(
  properties: SalesTableProperty[],
  options: SalesDealOptions,
  managers: PropertyOption[],
): DealColumn[] {
  const column = (
    key: string,
    name: string,
    type: PropertyType,
    editable: boolean,
    value: DealColumn['value'],
    items?: PropertyOption[],
  ): DealColumn => ({ key, name, type, builtIn: true, editable, value, options: items });
  return [
    column(TITLE_KEY, '딜 이름', 'TEXT', true, (row) => row.name),
    column(LEAD_KEY, '리드', 'TEXT', true, (row) =>
      [row.salesLead.companyName, row.salesLead.name].filter(Boolean).join(' '),
    ),
    column('status', '상태', 'SELECT', true, (row) => row.statusId, choices(options.statuses)),
    column('periodStartDate', '기간 시작일', 'DATE', true, (row) => row.periodStartDate),
    column('periodEndDate', '기간 종료일', 'DATE', true, (row) => row.periodEndDate),
    column(
      'manager',
      '담당자',
      'SELECT',
      true,
      (row) => (row.manager ? String(row.manager.userId) : null),
      managers,
    ),
    { ...column('amount', '금액', 'NUMBER', true, (row) => row.payment.amount), width: 140 },
    column('paid', '결제 완료', 'CHECKBOX', true, (row) => row.payment.paid),
    column('paidDate', '결제일', 'DATE', true, (row) => row.payment.paidDate),
    column('memo', '메모', 'TEXT', true, (row) => row.memo),
    {
      ...column('legacyId', '옛 딜 id', 'TEXT', false, (row) => row.legacyId),
      defaultHidden: true,
    },
    ...customColumns<SalesDeal>(properties, (row) => row.customFields),
  ];
}

/**
 * 리드 롤업 칸(2026-12-09 사용자). 딜이 붙은 리드·고객사 행의 세일즈 정보를 노션 롤업처럼 읽어 보인다. 세일즈 보드에서 온 칸이라
 * 기본으로 숨기고(`defaultHidden`) 숨기기 메뉴에서 켠다. 읽기만 한다. 세일즈 보드 목록 표의 사용자 속성(`leadProperties`)도
 * `리드 · 이름` 으로 함께 온다. 키는 `lead.` 로 시작해 딜 표의 속성 id 와 겹치지 않는다.
 */
export function leadColumns(leadProperties: SalesTableProperty[]): DealColumn[] {
  const column = (
    key: string,
    name: string,
    value: (row: SalesDeal) => string | null,
  ): DealColumn => ({
    key: `lead.${key}`,
    name,
    type: 'TEXT',
    builtIn: true,
    editable: false,
    defaultHidden: true,
    value,
  });
  return [
    column('kind', '리드 구분', (row) => salesLeadKindLabel(row.salesLead.kind)),
    column('stage', '리드 단계', (row) => row.salesLead.stage?.name ?? null),
    column('category', '리드 카테고리', (row) => row.salesLead.category?.name ?? null),
    column('manager', '리드 담당자', (row) => row.salesLead.manager?.name ?? null),
    column('title', '리드 직함', (row) => row.salesLead.title),
    column('email', '리드 이메일', (row) => row.salesLead.email),
    ...customColumns<SalesDeal>(leadProperties, (row) => row.salesLead.customFields).map(
      (item): DealColumn => ({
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

/** 정렬이 없을 때의 순서. 매출 날짜(결제일, 없으면 기간 시작일)가 늦은 순이고, 없으면 뒤, 같으면 최근 등록 순이다. */
export function byRevenueDateDesc(rows: SalesDeal[]): SalesDeal[] {
  return [...rows].sort((a, b) => {
    const left = revenueDate(a);
    const right = revenueDate(b);
    if (left !== right) {
      if (!left) return 1;
      if (!right) return -1;
      return right.localeCompare(left);
    }
    return b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
  });
}
