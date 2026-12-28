import { computeDday, isDdayUrgent, isRecruitmentClosed } from '@/shared/lib/dday';
import type { Activity } from './types';

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/** 공용 D-day 계산에 넘길 모집 기간. 마감일이 없으면 상시 모집으로 본다. */
export function recruitmentOf({ recruitEnd }: Pick<Activity, 'recruitEnd'>) {
  return {
    recruitmentType: recruitEnd ? ('PERIOD' as const) : ('ALWAYS_OPEN' as const),
    recruitmentEndAt: recruitEnd,
  };
}

/** 카드·사이드바 배지의 문구와 색. 부트캠프 배지(`BootcampBadge`)와 같은 규칙이다. */
export function recruitmentBadge(activity: Pick<Activity, 'recruitEnd'>): {
  label: string;
  tone: 'main' | 'urgent' | 'neutral';
} {
  const { recruitmentType, recruitmentEndAt } = recruitmentOf(activity);
  if (isRecruitmentClosed(recruitmentType, recruitmentEndAt)) {
    return { label: '모집 마감', tone: 'neutral' };
  }
  const dday = computeDday(recruitmentType, recruitmentEndAt);
  if (dday && isDdayUrgent(recruitmentType, recruitmentEndAt)) {
    return { label: dday, tone: 'urgent' };
  }
  return { label: recruitmentEndAt ? '모집중' : '상시 모집', tone: 'main' };
}

/** `1/10(일) 마감`. 원문 표에 마감 시각이 없어 날짜까지만 적는다. */
export function formatDeadline({ recruitEnd }: Pick<Activity, 'recruitEnd'>): string {
  if (!recruitEnd) {
    return '상시 모집';
  }
  const [year = 0, month = 1, day = 1] = recruitEnd.split('-').map(Number);
  const weekday = WEEKDAY_LABELS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${month}/${day}(${weekday}) 마감`;
}
