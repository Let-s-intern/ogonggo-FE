import { Link } from 'react-router';
import { cn } from '@ogonggo/ui';

/**
 * `오늘 팔로업` 칩. 다음 액션일이 오늘이거나 지난 리드 수를 옆에 적는다. 목록 위에 따로 띄우던 노란 안내줄을 대신한다
 * (2026-12-01 사용자: 안내줄 디자인이 별로). 지난 수는 마우스를 올리면 보인다.
 *
 * 세일즈 보드에서는 누르면 그 리드만 남기는 토글이고(`pressed`), 리드 목록에서는 보드의 팔로업 보기로 가는 링크로 쓴다(`href`).
 */
export function FollowUpChip({
  dueCount,
  overdueCount,
  pressed,
  onClick,
  href,
}: {
  dueCount: number;
  overdueCount: number;
  pressed?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const className = cn(
    // 검색창·검색 버튼(`Button size="sm"`)과 같은 높이·글자. 툴바에 나란히 서므로 어긋나면 바로 보인다.
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors',
    pressed
      ? 'border-gray-900 bg-gray-900 text-white'
      : 'border-gray-300 bg-white text-gray-900 hover:bg-gray-50',
  );
  const content = (
    <>
      오늘 팔로업
      {/* 숫자는 색 배지 없이 회색 글자로 둔다(2026-12-01 사용자: 빨간 숫자가 별로). 칸반 칸 머리 숫자와 같은 모양이다. */}
      <span className={cn('font-normal', pressed ? 'text-gray-300' : 'text-gray-500')}>
        {dueCount}
      </span>
    </>
  );
  const title =
    dueCount > 0
      ? `다음 액션일이 오늘이거나 지난 리드 ${dueCount}명${overdueCount > 0 ? ` (지남 ${overdueCount}명)` : ''}`
      : '오늘 팔로업할 리드가 없어요';

  return href ? (
    <Link to={href} className={className} title={title}>
      {content}
    </Link>
  ) : (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={className}
      title={title}
    >
      {content}
    </button>
  );
}
