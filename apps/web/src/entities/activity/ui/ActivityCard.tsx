import { ImpressionTracker } from '@/shared/analytics/ImpressionTracker';
import { TrackedLink } from '@/shared/analytics/TrackedLink';
import { adPostingClickEvent, type AdSlot } from '@/shared/ads/adPosting';
import { AdLabel } from '@/shared/ads/AdLabel';
import { displayNames, formatDuration, formatReward } from '../model/format';
import { formatDeadline } from '../model/recruitment';
import type { Activity } from '../model/types';
import { ActivityBadge } from './ActivityBadge';
import { ActivityThumbnail } from './ActivityThumbnail';

const NO_VALUE = '정보 없음';

/** 카드 아래 회색 상자의 세 줄. 대외활동은 대상·기간·혜택, 공모전은 대상·상금·마감이다. */
function cardFacts(activity: Activity): [string, string][] {
  const target: [string, string] = ['대상', displayNames(activity.target) ?? NO_VALUE];
  if (activity.kind === 'contest') {
    return [
      target,
      ['상금', activity.reward ? `총 ${formatReward(activity.reward)}` : NO_VALUE],
      ['마감', formatDeadline(activity).replace(' 마감', '')],
    ];
  }
  const period = [formatDuration(activity), displayNames(activity.region)].filter(Boolean);
  return [
    target,
    ['기간', period.join(' · ') || NO_VALUE],
    ['혜택', displayNames(activity.benefits) ?? NO_VALUE],
  ];
}

/**
 * 대외활동·공모전 목록 카드. 북마크와 조회수는 백엔드에 대외활동이 없어 그리지 않는다. `ad` 를 주면 광고 카드다. 모양은 같고
 * 주최사 이름 앞에 `AD` 가 붙으며, 노출과 클릭을 광고 이벤트로 센다.
 */
export function ActivityCard({ activity, ad }: { activity: Activity; ad?: AdSlot }) {
  const target = { targetType: 'ACTIVITY' as const, targetId: activity.id };
  const card = (
    <TrackedLink
      href={`/activities/${activity.id}`}
      prefetch={false}
      className="group flex h-full flex-col gap-2"
      events={ad ? [adPostingClickEvent(ad, 'activity', activity.id)] : []}
      adClick={ad ? { exposureId: ad.adId, source: 'AD_CARD', target } : undefined}
    >
      <ActivityThumbnail activity={activity} />
      <p className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-500">
        <span className="truncate">{displayNames(activity.category)}</span>
        <ActivityBadge activity={activity} />
      </p>
      <p className="flex min-w-0 items-center gap-1 text-sm text-gray-500">
        {ad?.adLabel ? <AdLabel /> : null}
        <span className="truncate">{activity.host}</span>
      </p>
      <p className="line-clamp-2 break-keep text-pretty wrap-anywhere text-sm font-bold text-gray-900 transition-colors group-hover:text-blue-500 md:text-base">
        {activity.title}
      </p>
      <dl className="mt-auto flex flex-col gap-1 rounded-md bg-gray-50 p-3 text-xs md:text-sm">
        {cardFacts(activity).map(([label, value]) => (
          <div key={label} className="flex min-w-0 gap-2">
            <dt className="shrink-0 text-gray-500">{label}</dt>
            <dd className="truncate font-medium text-gray-700">{value}</dd>
          </div>
        ))}
      </dl>
    </TrackedLink>
  );
  return ad ? (
    <ImpressionTracker
      contentEvent={{ type: 'IMPRESSION', ...target, exposureId: ad.adId, source: 'AD_CARD' }}
    >
      {card}
    </ImpressionTracker>
  ) : (
    card
  );
}
