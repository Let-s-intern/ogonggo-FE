import { Badge } from '@ogonggo/ui';
import { recruitmentBadge } from '../model/recruitment';
import type { Activity } from '../model/types';

/** 카드의 모집 배지. 부트캠프 카드의 `BootcampBadge` 와 같은 모양이다. */
export function ActivityBadge({ activity }: { activity: Activity }) {
  const { label, tone } = recruitmentBadge(activity);
  return (
    <Badge tone={tone} className="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold">
      {label}
    </Badge>
  );
}
