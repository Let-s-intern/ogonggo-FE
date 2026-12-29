import {
  ACTIVITY_BENEFIT_OPTIONS,
  ACTIVITY_FIELD_OPTIONS,
  ACTIVITY_TARGET_OPTIONS,
  activityLabels,
  enumOptions,
  type ActivitySummaryResponse,
} from '@ogonggo/api';
import { categoryCodeOf } from './categories';
import type { Activity } from './types';

/** 백엔드의 목록 항목(광고 카드의 `activity`)을 화면이 쓰는 모양으로 옮긴다. 상금은 원을 만원으로 바꾼다. */
export function toActivity(item: ActivitySummaryResponse): Activity {
  const names = (options: Parameters<typeof activityLabels>[0], values: string[]) =>
    activityLabels(options, values).join(', ') || undefined;
  const fields = activityLabels(ACTIVITY_FIELD_OPTIONS[item.type], item.fields);
  return {
    id: item.id,
    kind: item.type === 'CONTEST' ? 'contest' : 'activity',
    title: item.title,
    host: item.companyName,
    categoryCode: item.type === 'CONTEST' ? 'contest' : categoryCodeOf(fields),
    category: fields.join(' · '),
    target: names(ACTIVITY_TARGET_OPTIONS, item.targets),
    recruitStart: item.recruitmentStartAt?.slice(0, 10),
    recruitEnd: item.recruitmentEndAt?.slice(0, 10),
    activityStart: item.activityStartDate ?? undefined,
    activityEnd: item.activityEndDate ?? undefined,
    region: names(enumOptions('Region'), item.regions),
    benefits: names(ACTIVITY_BENEFIT_OPTIONS[item.type], item.benefits),
    reward: item.prizeAmount ? Math.round(item.prizeAmount / 10_000) : undefined,
    thumbnailUrl: item.representativeImageUrl ?? undefined,
    logoUrl: item.logoUrl ?? undefined,
    sourceUrl: '',
  };
}
