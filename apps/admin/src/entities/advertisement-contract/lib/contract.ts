import type {
  AdminAdvertisementContractSummaryResponseStatus,
  ListAdvertisementContractsSourceItem,
} from '@ogonggo/api/src/admin';

/**
 * 유료 광고 계약의 경로. 광고 신청 폼(`APPLICATION_FORM`)과 세일즈가 딜에서 만든 어드민 등록(`ADMIN`, LC-3730)이다. 기업회원
 * 공고 등록(`COMPANY_POSTING`)은 공고 하나에 자동으로 생기고 상태가 공고 검수를 따라가 계약 목록·리드 유료 광고 칸에 넣지 않는다
 * (서버 리드 집계 `SalesLeadContractMatcher.DEAL_SOURCES` 와 같다).
 */
export const PAID_CONTRACT_SOURCES: ListAdvertisementContractsSourceItem[] = [
  'APPLICATION_FORM',
  'ADMIN',
];

export const isPaidContractSource = (source: string) =>
  (PAID_CONTRACT_SOURCES as readonly string[]).includes(source);

/** 계약 상태 배지 색. 신청은 새로 온 것이라 눈에 띄게, 완료·반려는 끝난 것이라 회색이다. */
export const CONTRACT_STATUS_TONE: Record<
  AdminAdvertisementContractSummaryResponseStatus,
  'main' | 'urgent' | 'success' | 'neutral'
> = {
  REQUESTED: 'urgent',
  NEGOTIATING: 'main',
  APPROVED: 'success',
  IN_PROGRESS: 'success',
  COMPLETED: 'neutral',
  REJECTED: 'neutral',
};

/**
 * 계약이 성사된 상태(승인, 진행 중, 완료, LC-3740). `광고 계약` 목록이 보는 상태이고, 리드 상세는 이 상태의 계약에 결제 금액과
 * 게시 기간을 보인다. 매출 집계(`entities/sales-deal/model/aggregate.ts`)도 같은 상태를 센다.
 */
export const CONTRACTED_STATUSES = [
  'APPROVED',
  'IN_PROGRESS',
  'COMPLETED',
] as const satisfies readonly AdminAdvertisementContractSummaryResponseStatus[];

export const isContractedStatus = (status: string) =>
  (CONTRACTED_STATUSES as readonly string[]).includes(status);

/** 협의 금액. 없으면(`undefined`·`null`) 아직 정하지 않은 것이고 0 은 0원이다. */
export function formatPaymentAmount(amount: number | null | undefined): string {
  return amount == null ? '미정' : `${amount.toLocaleString('ko-KR')}원`;
}

/**
 * 딜에 고를 계약의 상태 차례. 이미 승인된 계약을 붙이는 일이 가장 많아 승인·진행 중·완료가 앞이고 반려는 끝난 것이라 맨
 * 뒤다.
 */
const PICK_STATUS_ORDER: Record<AdminAdvertisementContractSummaryResponseStatus, number> = {
  APPROVED: 0,
  IN_PROGRESS: 1,
  COMPLETED: 2,
  NEGOTIATING: 3,
  REQUESTED: 4,
  REJECTED: 5,
};

/**
 * 딜의 `기존 계약 연결` 목록 차례(`prd-deal-contract-picker.md` 결정 C). 다른 딜에 붙지 않은 계약 → 상태(승인, 진행 중, 완료,
 * 협의 중, 신청, 반려) → 신청일 최신 순이다. 신청일이 같으면 id 가 큰 것(나중에 만든 것)이 먼저다. 받은 배열은 바꾸지 않는다.
 */
export function sortPickableContracts<
  T extends {
    id: number;
    status: AdminAdvertisementContractSummaryResponseStatus;
    registeredAt: string;
  },
>(contracts: readonly T[], isLinkedElsewhere: (contractId: number) => boolean): T[] {
  return [...contracts].sort(
    (a, b) =>
      Number(isLinkedElsewhere(a.id)) - Number(isLinkedElsewhere(b.id)) ||
      PICK_STATUS_ORDER[a.status] - PICK_STATUS_ORDER[b.status] ||
      b.registeredAt.localeCompare(a.registeredAt) ||
      b.id - a.id,
  );
}
