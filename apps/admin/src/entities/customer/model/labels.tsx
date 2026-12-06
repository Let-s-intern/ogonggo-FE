import { enumLabel, enumOptions } from '@ogonggo/api';
import { Badge, type BadgeProps } from '@ogonggo/ui';

/**
 * 고객사 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다. 화면에 맞지 않으면 FE 에서 덮지 않고
 * 백엔드 `desc` 를 고친다(`docs/architecture.md` enum 절).
 */
export const CUSTOMER_SOURCE_OPTIONS = enumOptions('CustomerSource');
export const CUSTOMER_CATEGORY_OPTIONS = enumOptions('CustomerCategory');
export const CUSTOMER_STAGE_OPTIONS = enumOptions('CustomerStage');

/** 값이 없으면 `-`. 빈 칸은 안 그려진 것과 구분되지 않는다. */
export const customerSourceLabel = (value: string | undefined) =>
  value ? enumLabel('CustomerSource', value) : '-';
export const customerCategoryLabel = (value: string | undefined) =>
  value ? enumLabel('CustomerCategory', value) : '-';
export const customerStageLabel = (value: string) => enumLabel('CustomerStage', value);
export const customerMatchReasonLabel = (value: string) =>
  enumLabel('CustomerMemberMatchReason', value);

/** 진행 중 딜은 광고 계약이라 계약 상태 라벨을 그대로 쓴다. */
export const customerDealStatusLabel = (value: string) =>
  enumLabel('AdvertisementContractStatus', value);

/** 연결한 회원의 상태(활성·탈퇴·정지). */
export const customerMemberStatusLabel = (value: string) => enumLabel('UserStatus', value);

/** 오공고 가입 칸. 가입만 초록이고 미가입은 회색이다. */
export function CustomerJoinedBadge({ joined }: { joined: boolean }) {
  const tone: BadgeProps['tone'] = joined ? 'success' : 'neutral';
  return <Badge tone={tone}>{joined ? '가입' : '미가입'}</Badge>;
}

/** `회사 - 이름`. 같은 회사 사람 목록과 삭제 확인 문구가 쓴다. */
export function customerDisplayName(customer: { companyName: string; name?: string | null }) {
  return customer.name ? `${customer.companyName} - ${customer.name}` : customer.companyName;
}

/**
 * 단계별 색. 컨택을 시작해 정산까지 갈수록 차가운 색에서 따뜻한 색으로 간다 — 컨택 시작(회색) → 논의(하늘) → 계약 대기(보라)
 * → 사업 진행(초록) → 광고 완료(청록) → 정산 완료(남색). 리드 단계 배지(`SalesLeadStageBadge`)와 같은 모양이다.
 */
const CUSTOMER_STAGE_STYLES: Record<string, { badge: string; dot: string }> = {
  CONTACT_STARTED: { badge: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  IN_DISCUSSION: { badge: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  AWAITING_CONTRACT: { badge: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
  IN_BUSINESS: { badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  AD_COMPLETED: { badge: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
  SETTLED: { badge: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500' },
};

export function CustomerStageBadge({ value }: { value: string }) {
  const style = CUSTOMER_STAGE_STYLES[value] ?? CUSTOMER_STAGE_STYLES.CONTACT_STARTED!;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-sm font-medium ${style.badge}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${style.dot}`} />
      {customerStageLabel(value)}
    </span>
  );
}
