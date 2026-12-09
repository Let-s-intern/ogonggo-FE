import { enumOptions } from '@ogonggo/api/src/admin';
import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 매출의 기준인 광고 계약 한 줄(PRD `prd-sales-contract-revenue.md` 3장). 백엔드가 아직 없어 목
 * (`mocks/admin/advertisementContractRevenue.ts`의 `GET /advertisement-contracts/revenue`)이 계약이고, 생성 타입에 없는 칸이라
 * 여기 손으로 적는다. 코드젠 뒤 생성 타입으로 바꾼다.
 *
 * - 매출 화면에는 광고 신청(`APPLICATION_FORM`)과 어드민 직접 추가(`MANUAL`) 계약만 온다. 비즈니스 공고 등록 계약은 세지 않는다.
 * - 광고 신청 계약의 회사명·계약 이름·금액·상태·기간은 계약 상세에서 고치고 매출 표에서는 읽기만 한다. 직접 추가 계약은 모든
 *   칸을 매출 표에서 고친다.
 */

export type RevenueContractSource = 'APPLICATION_FORM' | 'MANUAL';
export type ContractStatus = 'REQUESTED' | 'NEGOTIATING' | 'APPROVED' | 'REJECTED';

/** 결제 종류(고정 칸, 읽기만). 순서가 곧 보이는 순서다. */
export const REVENUE_SOURCE_OPTIONS: { id: RevenueContractSource; name: string }[] = [
  { id: 'APPLICATION_FORM', name: '광고 신청' },
  { id: 'MANUAL', name: '직접 추가' },
];

/** 계약 상태 4개. 이름은 enum 카탈로그(신청·협의 중·승인·반려)다. */
export const CONTRACT_STATUS_OPTIONS: { id: ContractStatus; name: string }[] = enumOptions(
  'AdvertisementContractStatus',
).map((option) => ({ id: option.value as ContractStatus, name: option.label }));

export const contractStatusName = (status: string) =>
  CONTRACT_STATUS_OPTIONS.find((option) => option.id === status)?.name ?? status;

export const revenueSourceName = (source: string) =>
  REVENUE_SOURCE_OPTIONS.find((option) => option.id === source)?.name ?? source;

/** 붙은 리드·고객사 행 요약. 매출 표의 리드 칸(기본으로 숨김)이 읽는다. */
export interface RevenueContractLead {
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
  /** 저장한 연결(`SAVED`)인지, 계약 회원을 연결 회원으로 둔 행(`MEMBER`)인지. */
  matchedBy: 'SAVED' | 'MEMBER';
}

export interface RevenueContract {
  id: number;
  source: RevenueContractSource;
  status: ContractStatus;
  companyName: string;
  /** 계약 이름. 광고 신청 계약은 공고명이다. */
  recruitmentTitle: string;
  /** 결제 금액. 없으면 `null` 이고 매출에는 0원으로 든다. */
  paymentAmount: number | null;
  /** 계약 회원. 비회원 신청과 직접 추가 계약은 `null`. */
  member: { userId: number; displayName: string } | null;
  /** 저장한 연결 리드·고객사 행. 광고 신청 계약은 비어 있으면 회원 연결 행이 `salesLead` 에 온다. */
  salesLeadId: number | null;
  salesLead: RevenueContractLead | null;
  /** 직접 추가는 적은 기간, 광고 신청은 계약 상품 기간(가장 이른 시작일~가장 늦은 종료일). */
  periodStartDate: string | null;
  periodEndDate: string | null;
  /** 직접 추가 계약만. 다른 경로는 `null`. */
  memo: string | null;
  legacyId: string | null;
  customFields: CustomFields;
  registeredAt: string;
  updatedAt: string;
}

export const isManualContract = (row: Pick<RevenueContract, 'source'>) => row.source === 'MANUAL';

/** 직접 추가 계약의 고정 칸 고치기(`PATCH /{id}/manual`). 보낸 칸만 바뀌고 `null` 은 비운다. */
export type ManualContractFields = Partial<
  Pick<
    RevenueContract,
    | 'companyName'
    | 'recruitmentTitle'
    | 'status'
    | 'paymentAmount'
    | 'periodStartDate'
    | 'periodEndDate'
    | 'memo'
    | 'legacyId'
    | 'salesLeadId'
  >
>;

/** 직접 추가(`POST /manual`). 회사명·계약 이름이 필수이고 상태가 없으면 신청이다. */
export interface CreateManualContractRequest extends Omit<
  ManualContractFields,
  'companyName' | 'recruitmentTitle'
> {
  companyName: string;
  recruitmentTitle: string;
  customFields?: CustomFields;
}

/** 가져오기 한 행(`POST /manual/imports`). 없는 값은 `null` 이다. */
export interface ImportManualContractRow {
  companyName: string;
  salesLeadId: number | null;
  recruitmentTitle: string;
  paymentAmount: number | null;
  status: ContractStatus;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: CustomFields;
}

/** 가져오기 결과. 옛 딜 id 가 이미 있거나 앞 행과 겹친 행은 건너뛴다. */
export interface ImportManualContractsResult {
  createdCount: number;
  skippedCount: number;
  skippedLegacyIds: string[];
}

/** 상태 묶음. 승인은 매출, 신청·협의 중은 진행 중, 반려는 어디에도 세지 않는다(PRD 3장 매출). */
export type RevenueGroup = 'REVENUE' | 'PENDING' | 'CLOSED';

export function revenueGroupOf(status: string): RevenueGroup {
  if (status === 'APPROVED') return 'REVENUE';
  if (status === 'REQUESTED' || status === 'NEGOTIATING') return 'PENDING';
  return 'CLOSED';
}

/**
 * 매출 날짜(그 달이 매출 월). 직접 추가는 기간 시작일, 광고 신청은 계약 상품의 가장 이른 시작일이고 없으면 계약 수정일이다.
 * 직접 추가에 시작일이 없으면 `null` 이라 월별·기간에서 빠진다.
 */
export const revenueDate = (
  row: Pick<RevenueContract, 'source' | 'periodStartDate' | 'updatedAt'>,
) =>
  row.source === 'MANUAL'
    ? row.periodStartDate
    : (row.periodStartDate ?? row.updatedAt.slice(0, 10));

export const revenueMonth = (
  row: Pick<RevenueContract, 'source' | 'periodStartDate' | 'updatedAt'>,
) => revenueDate(row)?.slice(0, 7) ?? null;

/** 계약의 회사명. 붙은 리드·고객사 행이 있으면 그 행의 회사명, 없으면 계약의 회사명이다. */
export const revenueCompanyName = (row: Pick<RevenueContract, 'salesLead' | 'companyName'>) =>
  row.salesLead?.companyName ?? row.companyName;
