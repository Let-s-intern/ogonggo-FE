import { enumLabel, enumOptions } from '@ogonggo/api';
import { Badge, type BadgeProps } from '@ogonggo/ui';

/**
 * 리드 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다. 화면에 맞지 않으면 FE 에서 덮지 않고
 * 백엔드 `desc` 를 고친다(`docs/architecture.md` enum 절).
 */
export const SALES_LEAD_STAGE_OPTIONS = enumOptions('SalesLeadStage');
export const SALES_LEAD_SOURCE_OPTIONS = enumOptions('SalesLeadSource');
export const SALES_LEAD_CONTACT_CHANNEL_OPTIONS = enumOptions('SalesLeadContactChannel');
export const SALES_LEAD_CATEGORY_OPTIONS = enumOptions('SalesLeadCategory');
export const SALES_LEAD_MEMBER_STATUS_OPTIONS = enumOptions('SalesLeadMemberStatus');

/** 값이 없으면 `-`. 빈 칸은 안 그려진 것과 구분되지 않는다. */
export const salesLeadSourceLabel = (value: string | undefined) =>
  value ? enumLabel('SalesLeadSource', value) : '-';
export const salesLeadContactChannelLabel = (value: string | undefined) =>
  value ? enumLabel('SalesLeadContactChannel', value) : '-';
export const salesLeadCategoryLabel = (value: string | undefined) =>
  value ? enumLabel('SalesLeadCategory', value) : '-';
export const salesLeadMatchReasonLabel = (value: string) =>
  enumLabel('SalesLeadMemberMatchReason', value);

/**
 * 단계별 색. 리드 목록 배지와 세일즈 보드 칸 머리가 같은 색을 쓴다. 영업이 앞으로 갈수록 차가운 색에서 따뜻한 색으로 간다
 * — 발굴(회색) → 컨택(하늘) → 응답(보라) → 미팅·제안(초록). 보류는 멈춘 것이라 주황으로 따로 띄운다.
 * `Badge` 톤은 다섯 가지뿐이라 단계 다섯을 나누지 못해 클래스를 여기 둔다.
 */
export const SALES_LEAD_STAGE_STYLES: Record<
  string,
  { badge: string; dot: string; bar: string; column: string }
> = {
  DISCOVERED: {
    badge: 'bg-gray-100 text-gray-700',
    dot: 'bg-gray-400',
    bar: 'bg-gray-300',
    column: 'bg-gray-50',
  },
  CONTACTED: {
    badge: 'bg-sky-50 text-sky-700',
    dot: 'bg-sky-500',
    bar: 'bg-sky-400',
    column: 'bg-sky-50/40',
  },
  RESPONDED: {
    badge: 'bg-violet-50 text-violet-700',
    dot: 'bg-violet-500',
    bar: 'bg-violet-400',
    column: 'bg-violet-50/40',
  },
  MEETING: {
    badge: 'bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-400',
    column: 'bg-emerald-50/40',
  },
  ON_HOLD: {
    badge: 'bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
    bar: 'bg-amber-400',
    column: 'bg-amber-50/40',
  },
};

export function salesLeadStageStyle(value: string) {
  return SALES_LEAD_STAGE_STYLES[value] ?? SALES_LEAD_STAGE_STYLES.DISCOVERED!;
}

export function SalesLeadStageBadge({ value }: { value: string }) {
  const style = salesLeadStageStyle(value);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-sm font-medium ${style.badge}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${style.dot}`} />
      {enumLabel('SalesLeadStage', value)}
    </span>
  );
}

/** 오공고 가입 칸. 연결됨만 초록, 후보는 확인이 필요하다는 뜻으로 주황이다. */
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

/** `회사 - 이름`. 이름을 아직 모르면 회사만 쓴다(발굴 단계). */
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
