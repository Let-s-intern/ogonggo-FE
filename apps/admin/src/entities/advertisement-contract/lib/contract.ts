import type { AdminAdvertisementContractSummaryResponseStatus } from '@ogonggo/api/src/admin';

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

/**
 * 계약 경로. 생성 enum 의 둘(광고 신청, 비즈니스 공고 등록)에 어드민 직접 추가(`MANUAL`)를 더한 손 타입이다(BE 전, 목
 * `mocks/admin/advertisementContractRevenue.ts`). 코드젠 뒤 생성 enum 으로 바꾼다.
 */
export type ContractSource = 'APPLICATION_FORM' | 'COMPANY_POSTING' | 'MANUAL';

export const CONTRACT_SOURCE_LABEL: Record<ContractSource, string> = {
  APPLICATION_FORM: '광고 신청',
  COMPANY_POSTING: '비즈니스 공고 등록',
  MANUAL: '직접 추가',
};

/** 경로 이름. 모르는 값은 그대로 보인다. */
export const contractSourceLabel = (source: string) =>
  CONTRACT_SOURCE_LABEL[source as ContractSource] ?? source;
