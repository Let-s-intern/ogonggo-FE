import { activityDays, monthsOf, splitNames } from './select';
import type { Activity, ActivityKind } from './types';

export const KIND_LABELS: Record<ActivityKind, string> = {
  activity: '대외활동',
  contest: '공모전',
};

/** 링커리어의 이름 중 화면에서 짧게 적는 것. */
const SHORT_NAMES: Record<string, string> = {
  '대상 제한 없음': '누구나',
  '지역 제한없음': '지역 제한 없음',
  '수료증 및 인증서': '수료증',
  '전문가/임직원 멘토링': '멘토링',
  봉사활동시간: '봉사시간',
};

export function displayName(name: string): string {
  return SHORT_NAMES[name] ?? name;
}

/** `활동비, 수료증 및 인증서` → `활동비 · 수료증`. 값이 없으면 `undefined`. */
export function displayNames(value: string | undefined): string | undefined {
  return splitNames(value).map(displayName).join(' · ') || undefined;
}

/** `10일`, `3주`, `3개월`. */
export function formatDuration(
  activity: Pick<Activity, 'activityStart' | 'activityEnd'>,
): string | undefined {
  const days = activityDays(activity);
  if (days === undefined) {
    return undefined;
  }
  if (days < 14) {
    return `${days}일`;
  }
  return days < 28 ? `${Math.round(days / 7)}주` : `${monthsOf(days)}개월`;
}

/** 만원 단위 상금. `1200` → `1,200만원`, `12000` → `1억 2,000만원`. */
export function formatReward(reward: number): string {
  const eok = Math.floor(reward / 10_000);
  const man = reward % 10_000;
  return [eok ? `${eok}억` : '', man ? `${man.toLocaleString('ko-KR')}만` : '']
    .filter(Boolean)
    .join(' ')
    .concat('원');
}

/** `2027-01-10` → `1/10`. */
export function formatMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}/${day}`;
}

/** `12/21 ~ 1/10`. 한쪽만 있으면 `~ 1/10`, 같은 날이면 하루만 적는다. */
export function formatDateRange(start: string | undefined, end: string | undefined): string {
  if (start && start === end) {
    return formatMonthDay(start);
  }
  return `${start ? formatMonthDay(start) : ''} ~ ${end ? formatMonthDay(end) : ''}`.trim();
}
