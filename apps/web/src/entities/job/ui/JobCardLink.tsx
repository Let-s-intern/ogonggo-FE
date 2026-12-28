'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { recordAdClick, type AdClick } from '@/shared/analytics/contentEvents';
import {
  cardImpressionEvent,
  staysInThisTab,
  type CardImpressionSource,
} from '@/shared/analytics/contentEventQueue';
import { ImpressionTracker } from '@/shared/analytics/ImpressionTracker';
import { track, type DataLayerEvent, type DataLayerParams } from '@/shared/analytics/dataLayer';
import { rememberListSource } from '../model/listSource';

export interface JobCardTracking {
  /** 카드가 놓인 목록. `main` | `calendar` | `similar` | `scrap` | `about` */
  listSource: string;
  /** 지금 페이지 목록 안의 순서, 1부터. 달력 주간 막대처럼 순서가 없는 자리는 `null` 이다. */
  listPosition: number | null;
  /** 목록 페이지 번호, 1부터. 페이지가 없는 목록은 1 이다. */
  pageNumber: number;
}

export type JobCardLinkProps = ComponentProps<typeof Link> & {
  jobId: number;
  /** `toJobInfo` 결과. 서버 카드에서 만들어 넘긴다. */
  jobInfo?: DataLayerParams;
  /** 없으면 보통 링크다. 스토리처럼 목록 밖에 놓인 카드가 그렇다. */
  tracking?: JobCardTracking;
  /** `job_card_click` 뒤에 더 보낼 것. 광고 카드의 `ad_posting_click` 이 여기로 온다. */
  extraEvents?: DataLayerEvent[];
  /** 광고 카드면 그 값. 누를 때 `AD_CLICK` 을 보내고 상세로 노출 id 를 넘긴다. */
  adClick?: AdClick;
  /**
   * 일반 카드의 노출(`CARD_IMPRESSION`)을 센다면 카드가 놓인 자리의 유입 경로. 없으면 세지 않는다. 광고 카드(`adClick`)는 광고
   * 노출(`IMPRESSION`)을 감싼 쪽이 보내므로 여기서는 보내지 않는다. 링크를 `ImpressionTracker` 로 감싸는 칸이라 줄이나 막대처럼
   * 링크만 있는 자리가 쓴다. 카드(`JobCard`)는 자기가 감싸 이 값을 넘기지 않는다.
   */
  impressionSource?: CardImpressionSource;
};

/**
 * 공고 상세로 가는 카드 링크. 누르면 `job_card_click` 을 보내고, 상세 조회가 읽을 목록 출처를
 * 남긴다(`../model/listSource.ts`).
 *
 * 카드 안의 북마크 버튼은 이 링크의 형제라 눌러도 여기로 오지 않는다 — 명세가
 * `stopPropagation` 으로 막으라는 경우가 마크업에서 이미 막혀 있다.
 */
export function JobCardLink({
  jobId,
  jobInfo,
  tracking,
  extraEvents,
  adClick,
  impressionSource,
  onClick,
  onAuxClick,
  ...props
}: JobCardLinkProps) {
  const link = (
    <Link
      // 상세 조회수는 상세 페이지의 서버 렌더가 올린다. 화면에 들어온 카드를 미리 불러오면 열지도 않은
      // 공고의 조회수가 오르므로 기본으로 끈다. 필요한 자리만 `prefetch` 를 넘겨 다시 켠다.
      prefetch={false}
      {...props}
      onClick={(e) => {
        if (jobInfo && tracking) {
          track('job_card_click', {
            ...jobInfo,
            list_source: tracking.listSource,
            list_position: tracking.listPosition,
            page_number: tracking.pageNumber,
          });
          rememberListSource(jobId, tracking.listSource);
        }
        for (const { event, params } of extraEvents ?? []) {
          track(event, params);
        }
        if (adClick) {
          recordAdClick(adClick, { sameTab: staysInThisTab(e, props.target) });
        }
        onClick?.(e);
      }}
      onAuxClick={(e) => {
        // 가운데 클릭은 `onClick` 이 불리지 않는다. 광고 클릭만 센다 — 새 탭으로 열리므로 노출 id 는 남기지 않는다.
        if (adClick && e.button === 1) {
          recordAdClick(adClick, { sameTab: false });
        }
        onAuxClick?.(e);
      }}
    />
  );
  const contentEvent = cardImpressionEvent({
    targetType: 'JOB',
    targetId: jobId,
    source: impressionSource,
    isAd: Boolean(adClick),
  });
  return contentEvent ? (
    <ImpressionTracker contentEvent={contentEvent}>{link}</ImpressionTracker>
  ) : (
    link
  );
}
