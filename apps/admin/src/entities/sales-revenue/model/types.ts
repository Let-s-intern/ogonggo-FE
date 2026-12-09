import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 세일즈 매출 기록. 리드·고객사 행 하나에 붙은 결제 한 건이다. 백엔드가 아직 없어 목(`mocks/admin/salesRevenues.ts`)이
 * 계약이고, 생성 타입이 없어 여기 손으로 적는다. 백엔드가 생기면 생성 타입으로 바꾼다.
 */

/** 광고상품 결제(광고 계약 하나를 가리키고 금액은 계약에서 읽음)와 기타 결제(금액을 직접 적음). */
export type SalesRevenueKind = 'AD_PRODUCT' | 'OTHER';

export const SALES_REVENUE_KIND_OPTIONS: { value: SalesRevenueKind; label: string }[] = [
  { value: 'AD_PRODUCT', label: '광고상품' },
  { value: 'OTHER', label: '기타' },
];

/** 옛 세일즈 대시보드의 딜 상태(`DEAL_STATUS`) 순서 그대로다. */
export const SALES_REVENUE_STATUS_OPTIONS = [
  { value: 'NOT_STARTED', label: '시작 전' },
  { value: 'DISCUSSING', label: '논의 진행 중' },
  { value: 'IN_PROGRESS', label: '사업 진행 중' },
  { value: 'AD_DONE', label: '광고 완료' },
  { value: 'REPORT_DONE', label: '보고 완료' },
  { value: 'DONE', label: '완료' },
  { value: 'DROP', label: 'Drop' },
  { value: 'FAIL', label: 'Fail' },
] as const;

export type SalesRevenueStatus = (typeof SALES_REVENUE_STATUS_OPTIONS)[number]['value'];

export const salesRevenueKindLabel = (kind: SalesRevenueKind) =>
  SALES_REVENUE_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;

export const salesRevenueStatusLabel = (status: SalesRevenueStatus) =>
  SALES_REVENUE_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/** 목록 한 줄. 없는 값은 `null` 이다. */
export interface SalesRevenue {
  id: number;
  kind: SalesRevenueKind;
  salesLeadId: number;
  salesLead: { id: number; kind: 'LEAD' | 'CUSTOMER'; companyName: string; name: string | null };
  advertisementContractId: number | null;
  advertisementContract: {
    id: number;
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

/** 고정 칸 수정(`PATCH`). 보낸 칸만 바뀌고 `null` 은 비운다. 종류는 바꾸지 않는다. */
export type SalesRevenueFields = Partial<
  Pick<
    SalesRevenue,
    | 'name'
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

/** 만들기(`POST`). 종류·연결 행·이름이 필수이고, 광고상품은 계약이, 기타는 금액을 적을 수 있다. */
export interface CreateSalesRevenueRequest extends Omit<
  SalesRevenueFields,
  'name' | 'salesLeadId'
> {
  kind: SalesRevenueKind;
  salesLeadId: number;
  name: string;
  customFields?: CustomFields;
}
