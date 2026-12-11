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

/** 계약 상태 배지 색. 신청은 새로 온 것이라 눈에 띄게, 반려는 끝난 것이라 회색이다. */
export const CONTRACT_STATUS_TONE: Record<
  AdminAdvertisementContractSummaryResponseStatus,
  'main' | 'urgent' | 'success' | 'neutral'
> = {
  REQUESTED: 'urgent',
  NEGOTIATING: 'main',
  APPROVED: 'success',
  REJECTED: 'neutral',
};

/** 협의 금액. 없으면(`undefined`·`null`) 아직 정하지 않은 것이고 0 은 0원이다. */
export function formatPaymentAmount(amount: number | null | undefined): string {
  return amount == null ? '미정' : `${amount.toLocaleString('ko-KR')}원`;
}
