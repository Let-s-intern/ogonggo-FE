import { enumLabel, enumOptions } from '@ogonggo/api';
import { Badge, type BadgeProps } from '@ogonggo/ui';

/**
 * 리드·고객사 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다. 화면에 맞지 않으면 FE 에서 덮지
 * 않고 백엔드 `desc` 를 고친다(`docs/architecture.md` enum 절).
 *
 * 단계·출처·연락 수단은 enum 이 아니라 운영자가 바꾸는 세일즈 옵션이라 여기 없다. 화면이 옵션 훅(`entities/sales-option`)
 * 으로 선택지와 단계 배지를 만든다.
 */
export const SALES_LEAD_KIND_OPTIONS = enumOptions('SalesLeadKind');
export const SALES_LEAD_CATEGORY_OPTIONS = enumOptions('SalesLeadCategory');
export const SALES_LEAD_MEMBER_STATUS_OPTIONS = enumOptions('SalesLeadMemberStatus');

/** 구분(리드, 고객사). */
export const salesLeadKindLabel = (value: string) => enumLabel('SalesLeadKind', value);

/** 값이 없으면 `-`. 빈 칸은 안 그려진 것과 구분되지 않는다. */
export const salesLeadCategoryLabel = (value: string | undefined) =>
  value ? enumLabel('SalesLeadCategory', value) : '-';
export const salesLeadMatchReasonLabel = (value: string) =>
  enumLabel('SalesLeadMemberMatchReason', value);

/** 진행 중 딜은 광고 계약이라 계약 상태 라벨을 그대로 쓴다. */
export const salesLeadDealStatusLabel = (value: string) =>
  enumLabel('AdvertisementContractStatus', value);

/** 연결한 회원의 상태(활성·탈퇴·정지). */
export const salesLeadLinkedMemberStatusLabel = (value: string) => enumLabel('UserStatus', value);

/** 오공고 회원 연결 칸. 연결됨만 초록, 후보는 확인이 필요하다는 뜻으로 주황이다. */
const MEMBER_STATUS_TONES: Record<string, BadgeProps['tone']> = {
  LINKED: 'success',
  CANDIDATE: 'urgent',
  COMPANY_CANDIDATE: 'urgent',
  NONE: 'neutral',
};

export function SalesLeadMemberStatusBadge({ value }: { value: string }) {
  return (
    <Badge tone={MEMBER_STATUS_TONES[value] ?? 'neutral'}>
      {enumLabel('SalesLeadMemberStatus', value)}
    </Badge>
  );
}

/** 오공고 가입 칸(회사 기준). 가입만 초록이고 미가입은 회색이다. */
export function SalesLeadJoinedBadge({ joined }: { joined: boolean }) {
  const tone: BadgeProps['tone'] = joined ? 'success' : 'neutral';
  return <Badge tone={tone}>{joined ? '가입' : '미가입'}</Badge>;
}

/** `회사 - 이름`. 이름을 아직 모르면 회사만 쓴다. 같은 회사 사람 목록과 삭제 확인 문구도 쓴다. */
export function salesLeadDisplayName(lead: { companyName: string; name?: string | null }): string {
  return lead.name ? `${lead.companyName} - ${lead.name}` : lead.companyName;
}

/** 다음 액션일이 오늘이거나 지났는가. 한국 시간 날짜(`YYYY-MM-DD`)끼리 견준다. */
export function isFollowUpDue(nextActionDate: string | undefined, today: string): boolean {
  return Boolean(nextActionDate && nextActionDate <= today);
}

/** 한국 시간 오늘(`YYYY-MM-DD`). `en-CA` 는 날짜를 `YYYY-MM-DD` 로 쓰는 로케일이다. */
export function todayInSeoul(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}
