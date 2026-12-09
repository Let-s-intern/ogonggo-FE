import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 세일즈 매출 기록. 리드·고객사 행 하나에 붙은 결제 한 건이다. 백엔드가 아직 없어 목(`mocks/admin/salesRevenues.ts`)이
 * 계약이고, 생성 타입이 없어 여기 손으로 적는다. 백엔드가 생기면 생성 타입으로 바꾼다.
 */

/**
 * 종류와 상태는 운영자가 더하고 이름을 바꾸고 지우는 선택지다(`GET·PUT /sales-revenues/options`). 행에는 선택지 id 가 저장된다.
 * 시작 값은 옛 세일즈 대시보드의 딜 상태(`DEAL_STATUS`)이고 id 도 옛 값에서 왔다.
 */
export type SalesRevenueKind = string;
export type SalesRevenueStatus = string;

/** 광고상품 종류의 id. 광고 계약 하나를 가리키고 금액은 계약에서 읽는 고정 선택지라 지우지 못한다(이름은 바꿀 수 있다). */
export const AD_PRODUCT_KIND = 'AD_PRODUCT';

/** 상태 묶음. 매출은 합계에 들고, 진행 중은 진행 중 금액에 들고, 제외는 어디에도 세지 않는다. */
export type SalesRevenueStatusGroup = 'PENDING' | 'REVENUE' | 'CLOSED';

export const STATUS_GROUP_OPTIONS: { value: SalesRevenueStatusGroup; label: string }[] = [
  { value: 'REVENUE', label: '매출로 셈' },
  { value: 'PENDING', label: '진행 중' },
  { value: 'CLOSED', label: '세지 않음' },
];

export interface SalesRevenueKindOption {
  id: string;
  name: string;
}

export interface SalesRevenueStatusOption extends SalesRevenueKindOption {
  group: SalesRevenueStatusGroup;
}

export interface SalesRevenueOptions {
  kinds: SalesRevenueKindOption[];
  statuses: SalesRevenueStatusOption[];
}

export const EMPTY_REVENUE_OPTIONS: SalesRevenueOptions = { kinds: [], statuses: [] };

/** 선택지 이름. 지운 선택지를 가리키면 id 를 그대로 보인다. */
export const optionName = (options: readonly SalesRevenueKindOption[], id: string) =>
  options.find((option) => option.id === id)?.name ?? id;

export const statusGroupOf = (options: SalesRevenueOptions, status: SalesRevenueStatus) =>
  options.statuses.find((option) => option.id === status)?.group ?? 'CLOSED';

/** 목록 한 줄. 없는 값은 `null` 이다. */
export interface SalesRevenue {
  id: number;
  kind: SalesRevenueKind;
  /** 승인 계약으로 자동으로 만든 기록이 붙일 행을 못 찾았으면 `null` 이다. 회사 칸에서 붙인다. */
  salesLeadId: number | null;
  /** 붙은 리드·고객사 행의 요약. 매출 표의 리드 칸(기본으로 숨김)이 읽는다. 붙지 않았으면 `null`. */
  salesLead: {
    id: number;
    kind: 'LEAD' | 'CUSTOMER';
    companyName: string;
    name: string | null;
    title: string | null;
    email: string | null;
    stage: { id: number; name: string } | null;
    category: { id: number; name: string } | null;
    manager: { userId: number; name: string | null } | null;
    /** 세일즈 보드 목록 표의 사용자 정의 값. 키는 그 표 문서의 속성 id 다. */
    customFields: CustomFields;
  } | null;
  advertisementContractId: number | null;
  advertisementContract: {
    id: number;
    companyName: string;
    recruitmentTitle: string;
    status: string;
    paymentAmount: number | null;
  } | null;
  name: string;
  /** 기타는 적은 값, 광고상품은 계약의 결제 금액이다(읽기만 한다). */
  amount: number | null;
  status: SalesRevenueStatus;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  /** 옛 대시보드 딜 id. 옮겨 온 기록만 있다. */
  legacyId: string | null;
  customFields: CustomFields;
  createdAt: string;
}

/**
 * 고정 칸 수정(`PATCH`). 보낸 칸만 바뀌고 `null` 은 비운다. 종류를 광고상품으로 바꿀 때는 계약을 함께 보내고, 광고상품에서
 * 다른 종류로 바꾸면 서버가 계약을 떼고 계약의 결제 금액을 행의 금액으로 옮긴다.
 */
export type SalesRevenueFields = Partial<
  Pick<
    SalesRevenue,
    | 'name'
    | 'kind'
    | 'amount'
    | 'status'
    | 'periodStartDate'
    | 'periodEndDate'
    | 'memo'
    | 'legacyId'
    | 'salesLeadId'
    | 'advertisementContractId'
  >
>;

/** 매출 기록의 회사명. 붙은 행이 없으면 계약의 회사명이다. 둘 다 없으면 `null`. */
export const revenueCompanyName = (row: SalesRevenue) =>
  row.salesLead?.companyName ?? row.advertisementContract?.companyName ?? null;

/** 만들기(`POST`). 종류·회사(리드·고객사 행)·이름이 필수이고, 광고상품은 계약을, 다른 종류는 금액을 적는다. */
export interface CreateSalesRevenueRequest extends Omit<
  SalesRevenueFields,
  'name' | 'salesLeadId' | 'kind'
> {
  kind: SalesRevenueKind;
  salesLeadId: number;
  name: string;
  customFields?: CustomFields;
}

/** 가져오기 한 행(`POST /sales-revenues/imports`). 종류는 서버가 기타로 정한다. 없는 값은 `null` 이다. */
export interface ImportSalesRevenueRow {
  salesLeadId: number;
  name: string;
  amount: number | null;
  status: SalesRevenueStatus;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: CustomFields;
}

/** 가져오기 결과. 옛 딜 id 가 이미 있거나 앞 행과 겹친 행은 건너뛴다. */
export interface ImportSalesRevenuesResult {
  createdCount: number;
  skippedCount: number;
  skippedLegacyIds: string[];
}
