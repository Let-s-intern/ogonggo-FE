import { enumLabel, enumOptions } from '@ogonggo/api';
import { Badge, type BadgeProps } from '@ogonggo/ui';

/**
 * 고객사 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다. 화면에 맞지 않으면 FE 에서 덮지 않고
 * 백엔드 `desc` 를 고친다(`docs/architecture.md` enum 절).
 */
export const CUSTOMER_SOURCE_OPTIONS = enumOptions('CustomerSource');
export const CUSTOMER_CATEGORY_OPTIONS = enumOptions('CustomerCategory');

/** 값이 없으면 `-`. 빈 칸은 안 그려진 것과 구분되지 않는다. */
export const customerSourceLabel = (value: string | undefined) =>
  value ? enumLabel('CustomerSource', value) : '-';
export const customerCategoryLabel = (value: string | undefined) =>
  value ? enumLabel('CustomerCategory', value) : '-';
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
