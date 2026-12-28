import { listActivities } from '@/entities/activity/api/activityRepository';
import { ActivityCard } from '@/entities/activity/ui/ActivityCard';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';
import { buildActivityListHref, type ActivityListQuery } from '../lib/query';
import { ActivityListControls } from './ActivityListControls';

const PAGE_SIZE = 12;

/** 모집 중인 대외활동 목록. 부트캠프 목록과 같은 4열 그리드다. */
export async function ActivityList(query: ActivityListQuery) {
  const { items, pageInfo } = await listActivities({
    page: query.page,
    size: PAGE_SIZE,
    sort: query.sort,
    categoryCode: query.tab === 'all' ? undefined : query.tab,
    keyword: query.q,
  });

  return (
    <div className="flex w-full flex-col gap-6">
      <ActivityListControls query={query} />
      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">대외활동이 없습니다.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {items.map((activity) => (
            <li key={activity.id}>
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
