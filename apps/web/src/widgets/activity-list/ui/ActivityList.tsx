import { ACTIVITY_API_FLAG } from '@ogonggo/api';
import { listActivities } from '@/entities/activity/api/activityRepository';
import { toActivity } from '@/entities/activity/model/fromApi';
import { ACTIVITY_STATUSES } from '@/entities/activity/model/select';
import type { Activity } from '@/entities/activity/model/types';
import { ActivityCard } from '@/entities/activity/ui/ActivityCard';
import type { AdSlot } from '@/shared/ads/adPosting';
import { fetchAdPostings, MAX_AD_POSTINGS, toAdSlot } from '@/shared/ads/fetchAdPostings';
import { isFeatureEnabled } from '@/shared/api/featureFlag.server';
import { RememberListHref } from '@/shared/ui/ListReturnLink';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';
import { buildActivityListHref, type ActivityListQuery } from '../lib/query';
import { ActivityListControls } from './ActivityListControls';

const PAGE_SIZE = 12;

/**
 * 목록 맨 앞에 고정하는 광고(`ACTIVITY_LIST`). 첫 쪽에만, 필터를 걸지 않은 접수중 목록에만 둔다. 광고가 조건에 맞는지
 * 화면이 가릴 수 없기 때문이다. 종류 탭과 검색어는 화면이 가른다.
 */
async function fetchListAds(
  query: ActivityListQuery,
): Promise<{ activity: Activity; ad: AdSlot }[]> {
  if (
    query.page !== 1 ||
    query.status !== ACTIVITY_STATUSES[0].value ||
    Object.keys(query.filters).length > 0 ||
    !(await isFeatureEnabled(ACTIVITY_API_FLAG))
  ) {
    return [];
  }
  const keyword = query.q?.toLowerCase();
  return (await fetchAdPostings('ACTIVITY_LIST'))
    .flatMap((posting) =>
      posting.activity ? [{ posting, activity: toActivity(posting.activity) }] : [],
    )
    .filter(
      ({ activity }) =>
        (query.tab === 'all' || activity.kind === query.tab) &&
        (!keyword || `${activity.host} ${activity.title}`.toLowerCase().includes(keyword)),
    )
    .slice(0, MAX_AD_POSTINGS)
    .map(({ posting, activity }, index) => ({ activity, ad: toAdSlot(posting, index + 1) }));
}

/** 모집 중인 대외활동·공모전 목록. 부트캠프 목록과 같은 4열 그리드다. */
export async function ActivityList(query: ActivityListQuery) {
  const [{ items, pageInfo, filterGroups }, ads] = await Promise.all([
    listActivities({
      page: query.page,
      size: PAGE_SIZE,
      kind: query.tab === 'all' ? undefined : query.tab,
      status: query.status,
      sort: query.sort,
      filters: query.filters,
      keyword: query.q,
    }),
    fetchListAds(query),
  ]);
  const adIds = new Set(ads.map(({ activity }) => activity.id));
  const cards: { activity: Activity; ad?: AdSlot }[] = [
    ...ads,
    ...items.filter(({ id }) => !adIds.has(id)).map((activity) => ({ activity })),
  ];

  return (
    <div className="flex w-full flex-col gap-10">
      <RememberListHref
        kind="activities"
        href={buildActivityListHref(query, { page: query.page })}
      />
      <ActivityListControls
        query={query}
        filterGroups={filterGroups}
        totalCount={pageInfo.totalElements}
      />
      {cards.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">
          조건에 맞는 {query.tab === 'contest' ? '공모전이' : '대외활동이'} 없습니다.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
          {cards.map(({ activity, ad }) => (
            <li key={ad ? `ad-${ad.adId}` : activity.id} className="min-w-0">
              <ActivityCard activity={activity} ad={ad} />
            </li>
          ))}
        </ul>
      )}
      <NumberedPagination
        pageInfo={pageInfo}
        buildHref={(page) => buildActivityListHref(query, { page })}
      />
    </div>
  );
}
