'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@ogonggo/ui';
import { JobThumbnail } from '@/entities/job/ui/JobThumbnail';
import type { Activity } from '../model/types';

/** 분류별 바탕·글자색. 기타는 회색이다. */
const TONES: Record<string, string> = {
  supporters: 'bg-blue-50 text-blue-600',
  volunteer: 'bg-emerald-50 text-emerald-700',
  panel: 'bg-violet-50 text-violet-700',
  education: 'bg-amber-50 text-amber-700',
  lecture: 'bg-rose-50 text-rose-700',
  marketer: 'bg-orange-50 text-orange-600',
};

/**
 * 카드 썸네일(8:5). `poster` 면 상세 헤더의 세로 상자(3:4)다.
 * 링커리어 썸네일을 우선 보여 주고, 없거나 불러오지 못하면 주최사 로고 → 분야 색 위 주최사 이름 순으로 내린다.
 */
export function ActivityThumbnail({
  activity,
  poster = false,
}: {
  activity: Activity;
  poster?: boolean;
}) {
  const aspect = poster ? 'aspect-[3/4]' : 'aspect-[8/5]';
  const [thumbFailed, setThumbFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [activity.thumbnailUrl]);

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth === 0) {
      setThumbFailed(true);
    }
  }, [activity.thumbnailUrl]);

  if (activity.thumbnailUrl && !thumbFailed) {
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-lg border border-gray-200 bg-gray-100 transition-shadow group-hover:shadow-lg',
          aspect,
        )}
      >
        <img
          ref={imgRef}
          src={activity.thumbnailUrl}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover object-top"
          onError={() => setThumbFailed(true)}
        />
      </div>
    );
  }

  if (activity.logoUrl && !poster) {
    return (
      <JobThumbnail
        companyName={activity.host}
        coverImageUrl={activity.logoUrl}
        logoUrl={activity.logoUrl}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex w-full items-center justify-center overflow-hidden rounded-lg p-[8%] transition-shadow group-hover:shadow-lg',
        aspect,
        TONES[activity.categoryCode] ?? 'bg-gray-100 text-gray-600',
      )}
    >
      <span className="line-clamp-2 max-w-full break-keep text-center text-sm font-bold wrap-anywhere">
        {activity.host}
      </span>
    </div>
  );
}
