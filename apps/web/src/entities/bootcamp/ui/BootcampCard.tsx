import { BookmarkButton } from '@/features/bookmark';
import {
  isPromoted,
  type DataLayerEvent,
  type ProgramCardTracking,
} from '@/shared/analytics/dataLayer';
import {
  cardImpressionEvent,
  type CardImpressionSource,
} from '@/shared/analytics/contentEventQueue';
import type { ContentEvent } from '@/shared/analytics/contentEvents';
import { ImpressionTracker } from '@/shared/analytics/ImpressionTracker';
import { TrackedLink } from '@/shared/analytics/TrackedLink';
import { adParams, adPostingClickEvent, type AdSlot } from '@/shared/ads/adPosting';
import { AdLabel } from '@/shared/ads/AdLabel';
import { ViewCount } from '@/shared/ui/ViewCount';
import { toBootcampInfo } from '../model/analytics';
import { TUITION_TYPE_LABELS } from '../model/labels';
import type { BootcampSummary } from '../model/types';
import { BootcampBadge } from './BootcampBadge';
import { JobThumbnail } from '@/entities/job/ui/JobThumbnail';

export interface BootcampCardProps {
  bootcamp: BootcampSummary;
  /** 목록 안의 자리. 주면 누를 때 `program_card_click`, 광고 카드면 노출 때 `program_impression` 이 나간다. */
  tracking?: ProgramCardTracking;
  /**
   * 광고 공고 칸(`BOOTCAMP_LIST`, 이슈 #573). 주면 광고 값을 채우고, `adLabel` 이 켜진 칸에 회사명 앞 `AD` 를 붙인다. 광고 값이 차면
   * 노출 때 `program_impression` 이 나가고, 누르면 `ad_posting_click` 이 더 나간다. 카드 모양은 그대로다.
   */
  ad?: AdSlot;
  /**
   * 일반 카드의 노출(`CARD_IMPRESSION`)을 셀 때 카드가 놓인 자리의 유입 경로. 없으면 세지 않는다. 광고 카드(`ad`)는 이 값과
   * 상관없이 `IMPRESSION` 만 보낸다.
   */
  impressionSource?: CardImpressionSource;
}

/**
 * `교육부트캠프.png`의 목록 카드 — 썸네일 + 북마크 버튼 → `프로그램유형 · 수강료구분` 메타
 * 줄 + 배지 → 회사명 → 제목. 여백·라운드·글자 크기는 `entities/job/ui/JobCard.tsx`와 같다
 * (두 목록의 카드가 같은 그리드 안에서 같은 크기로 보여야 한다).
 *
 * `h-full`은 `JobCard`와 같은 이유다 — 같은 행에 제목 줄 수가 갈릴 때 아랫변을 맞춘다. 뿌리가
 * `<Link>`가 아니라 `relative`인 `div`인 것도 `JobCard`와 같은 이유다 — 링크와 북마크 버튼을
 * 형제로 둔다(PRD "카드 안의 버튼은 링크 밖에 둔다").
 *
 * 썸네일은 채용공고 카드와 같은 `JobThumbnail`이다. 대표 이미지(`representativeImageUrl`)를
 * 사진으로 볼지 로고로 볼지 같은 기준으로 가르고, 로고는 같은 넓이로 맞춰 그린다. 대표 이미지가
 * 없는 고용24 과정은 운영 회사 로고(`logoUrl`)다. 두 카드가 같은 그리드·같은 지면에 놓이므로
 * 규칙이 갈리면 로고 크기가 카드마다 달라 보인다(2026-10-02, 부트캠프 로고만 제각각 컸다).
 *
 * 그 로고도 대표 이미지 자리에 넣어 같은 판정을 받게 한다. 고용24 의 로고 칸에는 홍보 배너가
 * 자주 들어온다 — 양산직업학교 940x540(2026-10-21). 로고로 그리면 큰 배너가 작은 띠가 된다.
 * 진짜 로고는 작거나 정사각형에 가까워 판정에서 로고로 돌아간다.
 */
export function BootcampCard({ bootcamp, tracking, ad, impressionSource }: BootcampCardProps) {
  const metaParts = [bootcamp.programType, TUITION_TYPE_LABELS[bootcamp.tuitionType]];
  const badge = (
    <BootcampBadge
      recruitmentType={bootcamp.recruitmentType}
      recruitmentEndAt={bootcamp.recruitmentEndAt}
      status={bootcamp.status}
    />
  );

  const info = ad ? { ...toBootcampInfo(bootcamp), ...adParams(ad) } : toBootcampInfo(bootcamp);
  const listParams = tracking
    ? { ...info, list_position: tracking.listPosition, page_number: tracking.pageNumber }
    : null;
  const clickEvents: DataLayerEvent[] = [
    ...(listParams ? [{ event: 'program_card_click', params: listParams }] : []),
    ...(ad ? [adPostingClickEvent(ad, 'bootcamp', bootcamp.id)] : []),
  ];

  const card = (
    <div className="relative h-full">
      <TrackedLink
        href={`/bootcamps/${bootcamp.id}`}
        prefetch={false}
        className="group flex h-full flex-col gap-2"
        events={clickEvents}
        adClick={
          ad
            ? {
                exposureId: ad.adId,
                source: 'AD_CARD',
                target: { targetType: 'BOOTCAMP', targetId: bootcamp.id },
              }
            : undefined
        }
      >
        <JobThumbnail
          companyName={bootcamp.companyName}
          coverImageUrl={bootcamp.representativeImageUrl ?? bootcamp.logoUrl}
          logoUrl={bootcamp.logoUrl}
        />
        <p className="flex items-center justify-between gap-2 text-xs text-gray-400">
          <span className="truncate">{metaParts.join(' · ')}</span>
          <span className="hidden md:inline-flex">{badge}</span>
        </p>
        <p className="flex min-w-0 items-center gap-1 text-sm text-gray-500">
          {ad?.adLabel ? <AdLabel /> : null}
          <span className="truncate">{bootcamp.companyName}</span>
        </p>
        <p className="line-clamp-2 break-keep text-pretty break-words text-sm font-bold text-gray-900 transition-colors group-hover:text-blue-500">
          {bootcamp.title}
        </p>
        {/* 모바일은 제목 아래다(`docs/asset/v9 mobile/부트캠프.png`). `JobCard` 와 같은 이유다. */}
        <span className="flex md:hidden">{badge}</span>
        <ViewCount count={bootcamp.viewCount} className="mt-auto self-end" />
      </TrackedLink>
      <BookmarkButton
        kind="bootcamps"
        id={bootcamp.id}
        bookmarked={bootcamp.bookmarked}
        className="absolute top-2 right-2"
      />
    </div>
  );

  // 광고 카드는 광고 리포트의 노출(`IMPRESSION`, PRD 6.5)도 같은 때에, 일반 카드는 자리가 정해졌을 때 `CARD_IMPRESSION`(PRD 5.5)을
  // 센다. 광고 여부는 `cardImpressionEvent` 가 가른다.
  const adImpression: ContentEvent | null = ad
    ? {
        type: 'IMPRESSION',
        targetType: 'BOOTCAMP',
        targetId: bootcamp.id,
        exposureId: ad.adId,
        source: 'AD_CARD',
      }
    : null;
  const contentEvent =
    cardImpressionEvent({
      targetType: 'BOOTCAMP',
      targetId: bootcamp.id,
      source: impressionSource,
      isAd: Boolean(ad),
    }) ?? adImpression;
  const programImpression = listParams && isPromoted(info);
  return programImpression || contentEvent ? (
    <ImpressionTracker
      event={programImpression ? 'program_impression' : undefined}
      params={programImpression ? listParams : undefined}
      contentEvent={contentEvent ?? undefined}
    >
      {card}
    </ImpressionTracker>
  ) : (
    card
  );
}
