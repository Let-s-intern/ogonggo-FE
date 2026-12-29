import Link from 'next/link';
import { listActivities } from '@/entities/activity/api/activityRepository';
import {
  displayName,
  displayNames,
  formatDuration,
  formatReward,
  KIND_LABELS,
} from '@/entities/activity/model/format';
import { splitNames } from '@/entities/activity/model/select';
import type { Activity } from '@/entities/activity/model/types';
import { ActivityBadge } from '@/entities/activity/ui/ActivityBadge';

const SIMILAR_COUNT = 3;

function metaOf(activity: Activity): string {
  const field = displayName(splitNames(activity.category)[0] ?? '');
  const parts =
    activity.kind === 'contest'
      ? [field, activity.reward && `총 ${formatReward(activity.reward)}`]
      : [field, formatDuration(activity), displayNames(activity.region)];
  return parts.filter(Boolean).join(' · ');
}

/** 같은 종류·같은 분야의 접수 중인 글 셋을 마감이 가까운 순서로 보인다. */
export async function SimilarActivities({ activity }: { activity: Activity }) {
  const { items } = await listActivities({
    page: 1,
    size: SIMILAR_COUNT + 1,
    kind: activity.kind,
    status: 'open',
    sort: 'DEADLINE',
    filters: { field: splitNames(activity.category)[0] },
  });
  const similar = items.filter(({ id }) => id !== activity.id).slice(0, SIMILAR_COUNT);
  if (similar.length === 0) {
    return null;
  }

  return (
    <section>
      <h2 className="text-sm font-bold text-gray-900">비슷한 {KIND_LABELS[activity.kind]}</h2>
      <ul className="mt-1">
        {similar.map((item) => (
          <li key={item.id}>
            <Link
              href={`/activities/${item.id}`}
              prefetch={false}
              className="group flex items-center gap-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-gray-500">{metaOf(item)}</p>
                <p className="mt-1 line-clamp-2 break-keep text-pretty wrap-anywhere text-sm font-bold text-gray-900 transition-colors group-hover:text-blue-500">
                  {item.title}
                </p>
              </div>
              <ActivityBadge activity={item} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
