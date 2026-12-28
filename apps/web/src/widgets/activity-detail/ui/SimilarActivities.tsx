import Link from 'next/link';
import { listActivities } from '@/entities/activity/api/activityRepository';
import type { Activity } from '@/entities/activity/model/types';
import { ActivityBadge } from '@/entities/activity/ui/ActivityBadge';
import { ActivityThumbnail } from '@/entities/activity/ui/ActivityThumbnail';

const SIMILAR_COUNT = 3;

/** 같은 분야의 모집 중인 활동 셋. 모양은 부트캠프 상세의 `SimilarBootcamps` 와 같다. */
export async function SimilarActivities({ activity }: { activity: Activity }) {
  const { items } = await listActivities({
    page: 1,
    size: SIMILAR_COUNT + 1,
    sort: 'LATEST',
    categoryCode: activity.categoryCode,
  });
  const similar = items.filter(({ id }) => id !== activity.id).slice(0, SIMILAR_COUNT);
  if (similar.length === 0) {
    return null;
  }

  return (
    <section>
      <h2 className="text-sm font-bold text-gray-900">지금 보고 있는 활동과 비슷한 활동이에요</h2>
      <ul className="mt-1 divide-y divide-gray-100">
        {similar.map((item) => (
          <li key={item.id}>
            <Link
              href={`/activities/${item.id}`}
              prefetch={false}
              className="group flex items-center gap-4 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-xs text-gray-500">
                  <span className="truncate">{item.host}</span>
                  <ActivityBadge activity={item} />
                </p>
                <p className="mt-1 line-clamp-2 break-keep text-pretty break-words text-sm font-bold text-gray-800 group-hover:text-blue-500">
                  {item.title}
                </p>
              </div>
              <div className="w-24 shrink-0">
                <ActivityThumbnail activity={item} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
