import Link from 'next/link';
import type { Activity } from '../model/types';
import { ActivityBadge } from './ActivityBadge';
import { ActivityThumbnail } from './ActivityThumbnail';

/**
 * 대외활동 목록 카드. 줄 순서·여백·글자 크기는 부트캠프 카드(`BootcampCard`)와 같다. 북마크와 조회수는 백엔드에
 * 대외활동이 없어 그리지 않는다.
 */
export function ActivityCard({ activity }: { activity: Activity }) {
  return (
    <Link
      href={`/activities/${activity.id}`}
      prefetch={false}
      className="group flex h-full flex-col gap-2"
    >
      <ActivityThumbnail activity={activity} />
      <p className="flex items-center justify-between gap-2 text-xs text-gray-400">
        <span className="truncate">{activity.category}</span>
        <span className="hidden md:inline-flex">
          <ActivityBadge activity={activity} />
        </span>
      </p>
      <p className="truncate text-sm text-gray-500">{activity.host}</p>
      <p className="line-clamp-2 break-keep text-pretty break-words text-sm font-bold text-gray-900 transition-colors group-hover:text-blue-500">
        {activity.title}
      </p>
      <span className="flex md:hidden">
        <ActivityBadge activity={activity} />
      </span>
    </Link>
  );
}
