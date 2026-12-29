import { listActivities } from '@/entities/activity/api/activityRepository';
import { ActivityCard } from '@/entities/activity/ui/ActivityCard';
import { RememberListHref } from '@/shared/ui/ListReturnLink';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';
import { buildActivityListHref, type ActivityListQuery } from '../lib/query';
import { ActivityListControls } from './ActivityListControls';

const PAGE_SIZE = 12;

/** 모집 중인 대외활동·공모전 목록. 부트캠프 목록과 같은 4열 그리드다. */
export async function ActivityList(query: ActivityListQuery) {
  const { items, pageInfo, filterGroups } = await listActivities({
    page: query.page,
    size: PAGE_SIZE,
    kind: query.tab === 'all' ? undefined : query.tab,
    status: query.status,
    sort: query.sort,
    filters: query.filters,
    keyword: query.q,
  });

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
      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">
          조건에 맞는 {query.tab === 'contest' ? '공모전이' : '대외활동이'} 없습니다.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
          {items.map((activity) => (
            <li key={activity.id} className="min-w-0">
              <ActivityCard activity={activity} />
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
