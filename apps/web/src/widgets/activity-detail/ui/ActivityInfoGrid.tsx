import { capacityFromBody } from '@/entities/activity/model/bodySections';
import {
  displayName,
  displayNames,
  formatDuration,
  formatMonthDay,
  formatReward,
} from '@/entities/activity/model/format';
import type { Activity } from '@/entities/activity/model/types';

const NO_VALUE = '정보 없음';

function infoCells(activity: Activity): [string, string | undefined][] {
  if (activity.kind === 'contest') {
    return [
      ['응모 대상', displayNames(activity.target)],
      ['주최 기관', activity.organizationType && displayName(activity.organizationType)],
      ['접수 시작', activity.recruitStart && formatMonthDay(activity.recruitStart)],
      ['총상금', activity.reward ? formatReward(activity.reward) : undefined],
      ['시상 혜택', displayNames(activity.benefits)],
      ['접수 방법', activity.applyMethod],
    ];
  }
  return [
    ['모집 대상', displayNames(activity.target)],
    [
      '모집 인원',
      activity.capacity ?? (activity.detailHtml && capacityFromBody(activity.detailHtml)),
    ],
    ['활동 기간', formatDuration(activity)],
    ['활동 지역', displayNames(activity.region)],
    ['활동 혜택', displayNames(activity.benefits)],
    ['접수 방법', activity.applyMethod],
  ];
}

/** 헤더 카드 아래의 요약 여섯 칸. 시안의 제출물·1등 상금·결과 발표는 원문에 따로 적힌 값이 없어 다른 칸을 둔다. */
export function ActivityInfoGrid({ activity }: { activity: Activity }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl border border-gray-200 bg-gray-50 p-5 md:grid-cols-3 md:px-10">
      {infoCells(activity).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-blue-500">{label}</dt>
          <dd className="mt-1 break-keep wrap-anywhere text-sm font-semibold text-gray-900 md:text-base">
            {value || NO_VALUE}
          </dd>
        </div>
      ))}
    </dl>
  );
}
