import { Badge, cn } from '@ogonggo/ui';
import { BookmarkButton } from '@/features/bookmark';
import { CardNewsLinkButton } from '@/features/card-news-link';
import {
  computeDday,
  isDdayUrgent,
  isRecruitmentClosed,
  alwaysOpenLabel,
  closedLabel,
  isAlwaysOpen,
} from '@/shared/lib/dday';
import { adParams, adPostingClickEvent, type AdSlot } from '@/shared/ads/adPosting';
import { AdLabel } from '@/shared/ads/AdLabel';
import {
  cardImpressionEvent,
  type CardImpressionSource,
} from '@/shared/analytics/contentEventQueue';
import { ImpressionTracker } from '@/shared/analytics/ImpressionTracker';
import type { ContentEvent } from '@/shared/analytics/contentEvents';
import { ViewCount } from '@/shared/ui/ViewCount';
import { toJobInfo } from '../model/analytics';
import { getJobMajor } from '../model/job-major';
import { isNewJob } from '../model/new-job';
import { EMPLOYMENT_TYPE_LABELS, EXPERIENCE_TYPE_LABELS } from '../model/labels';
import type { JobRecommendation, JobSummary } from '../model/types';
import { CompanyLogo } from './CompanyLogo';
import { JobCardLink, type JobCardTracking } from './JobCardLink';
import { JobEducationSegment } from './JobEducationSegment';
import { NewJobMark } from './NewJobMark';
import { JobThumbnail } from './JobThumbnail';

export interface JobCardProps {
  job: JobSummary;
  /** 목록 안의 자리. 주면 누를 때 `job_card_click` 이 나간다. 스토리처럼 목록 밖이면 뺀다. */
  tracking?: JobCardTracking;
  /**
   * 오늘의 추천 공고가 붙이는 추천 문구. 주면 제목 아래에 박스가 생긴다. 제목·설명이 모두 비면
   * 박스 없이 일반 카드다.
   */
  recommendation?: JobRecommendation;
  /**
   * `grid` 는 전체 공고가 쓰는 테두리 없는 카드(기본)이고, `featured` 는 인기 공고·오늘의 추천 공고가
   * 쓰는 흰 상자 카드다. 껍데기 클래스와 배치만 다르고 북마크·추적·추천 박스는 같은 코드다.
   */
  variant?: 'grid' | 'featured';
  /**
   * 광고 공고 칸(이슈 #573). 주면 `adLabel` 이 켜진 칸에 회사명 앞 `AD` 를 붙이고, 이벤트의 광고 값(`is_promoted` 등)을 채우고, 누를 때
   * `ad_posting_click` 을 더 보낸다. 카드 모양은 그대로다.
   */
  ad?: AdSlot;
  /**
   * 광고 카드의 노출을 셀지. 겹쳐 놓은 탭의 고르지 않은 탭처럼 `visibility: hidden` 으로 가려진 자리는 끈다 — 화면 교차
   * 관찰은 가려진 요소도 보인다고 판정해 보이지 않는 노출이 세어진다(A10). 켜지면 그때부터 지켜본다. 기본은 켠다.
   */
  trackImpression?: boolean;
  /**
   * 일반 카드의 노출(`CARD_IMPRESSION`)을 셀 때 카드가 놓인 자리의 유입 경로. 없으면 세지 않는다(마이페이지 목록, 스토리).
   * 광고 카드(`ad`)는 이 값과 상관없이 `IMPRESSION` 만 보낸다.
   */
  impressionSource?: CardImpressionSource;
}

/**
 * `featured` 카드의 껍데기. 시안이 645px(PC)·185px(모바일)라 치수가 눈대중이어서 디자인 토큰에서 가장
 * 가까운 값으로 잡았다 — 원본을 받으면 이 줄과 `FEATURED_ACTIONS_CLASS` 만 고친다.
 *
 * 안쪽 여백은 모바일 `p-4`, PC `p-3` 이다. PC 는 8:5 썸네일이 여백만큼 들어가 있고, 모바일은 제목이
 * 바로 여백 안쪽에서 시작한다. 간격(`gap`)도 모바일이 한 단계 넓다(`gap-3`).
 */
const FEATURED_LINK_CLASS =
  'group flex h-full flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:gap-2 md:p-3';

/**
 * 북마크·카드뉴스 버튼 자리. 카드 안쪽 여백만큼 더 안쪽이다 — 모바일은 제목 오른쪽 끝, PC 는 안쪽에
 * 들어간 썸네일의 오른쪽 위다. 모바일에서는 버튼이 둘일 때(어드민) 세로로 쌓는다. 가로로 놓으면
 * 카드뉴스 버튼이 제목 끝을 덮는다. 제목의 오른쪽 여백(`pr-8`)이 이 한 칸 폭이다.
 */
const FEATURED_ACTIONS_CLASS =
  'absolute top-4 right-4 flex flex-col items-end gap-1 md:top-5 md:right-5 md:flex-row md:items-center';

/**
 * "인기 공고"와 "전체 공고" 두 섹션이 완전히 같은 카드 디자인을 쓰도록 만든 단일 컴포넌트다
 * (`widgets/job-list/ui/JobList.tsx`와 `widgets/popular-jobs/ui/PopularJobCard.tsx`가 예전엔
 * 따로 그려서 D-day 표시 방식이 서로 달랐다 — 사용자가 그 차이를 지적해 하나로 합쳤다).
 * 썸네일(북마크만) → "회사명  D-day 배지" → "N 제목" → "고용형태 · 직무 · 경력  조회수"(2026-11-05 사용자 시안).
 * "직무"(`job_major`)는 처음엔 대응 API 필드가 없다고 뺐었는데, 실제 목업(`상세 채용공고.png`
 * 리스트 카드 크롭)을 다시 보니 있었다 — 크롤러 DB엔 이 필드가 실제로 있어서(`job-major.ts`)
 * 넣는다, 없는 공고는 그 세그먼트만 뺀다.
 *
 * `h-full`은 같은 행에 제목 한 줄짜리와 두 줄짜리가 섞일 때를 위한 것이다. 없으면 카드가
 * 내용만큼만 높아 짧은 쪽 아랫변이 20px 떠 보인다(`entities/CardEdgeCases.stories.tsx` 실측).
 *
 * 마감된 공고는 D-day 자리에 회색 `모집 마감` 배지(`closedLabel`)가 들어간다. 전에는 배지가 통째로 빠져 메타 줄이
 * 20px에서 16px로 줄었다. 빈 자리로 두는 쪽도 높이는 맞지만 읽는 사람에게 아무 말도 하지
 * 않는다 — `BootcampCard`·`SideStudyCard`가 이미 같은 자리에 `마감`을 그린다.
 * 마감일이 없는 공고(상시채용·마감일 미정)는 같은 자리에 `상시 채용` 배지다(`alwaysOpenLabel`).
 *
 * 추천 문구(`recommendation`)가 있으면 박스를 그린다. 박스는 링크 안쪽이라 누르면 상세로 간다.
 * `grid` 는 맨 아래 줄 뒤에 놓는다. `featured` 는 카드 맨 아래에 놓는다 — 모바일은
 * 제목과 로고 줄 아래(D-day 알약은 로고 줄 안이라 박스 위쪽)이고, md 이상은 `mt-auto` 로 같은 행의
 * 카드끼리 박스 높이를 맞춘다. 제목은 굵은 파랑이고 한 줄에서 자른다. 설명은 회색이고 세 줄까지
 * 보인다(2026-10-16, 사용자). 어드민이 넣은 줄바꿈은 그대로 줄이 바뀐다(`whitespace-pre-line`).
 * 설명이 한두 줄이어도 박스는 세 줄 높이(`min-h-22`)를 유지해, 같은 행의
 * 카드끼리 박스 높이가 어긋나지 않는다.
 *
 * `featured` 는 PC 와 모바일이 한 컴포넌트의 반응형이다(두 모양을 따로 만들면 북마크·추적 코드가
 * 둘이 된다). md 이상은 `grid` 와 같은 세로 카드를 흰 상자에 담고, md 미만은 위에 제목(`line-clamp-3`),
 * 아래 한 줄에 작은 정사각 로고·직무·기업명·D-day 를 두는 가로로 넓은 카드다. 서버 렌더가 화면 폭을
 * 몰라 한쪽만 그릴 수 없으므로 두 모양의 글을 모두 그리고 CSS 로 가린다. 모바일의 작은 로고는
 * `JobThumbnail` 이 아니라 `CompanyLogo` 를 쓴다 — `JobThumbnail` 은 상자가 8:5 로 고정이고 로고
 * 크기 규칙도 그 비율 기준이라 정사각 칸에 쓸 수 없다. `CompanyLogo` 는 같은 로고 판독·여백 자르기
 * 규칙을 그대로 쓰고 칸에 맞춰 키운다(달력·신청 보드 카드가 같은 방식이다). 이 카드만의 이미지 규칙을
 * 새로 만들지 않는다.
 *
 * 뿌리가 `<Link>`가 아니라 `relative`인 `div`인 이유는 북마크 버튼이다. 링크 안에 버튼을 두면
 * 잘못된 마크업이고 누를 때 이동까지 함께 일어난다 — 링크와 버튼을 형제로 두고 버튼을 썸네일
 * 오른쪽 위에 겹친다(PRD "카드 안의 버튼은 링크 밖에 둔다"). 겹치는 자리는 전에 아이콘이 있던
 * 자리 그대로라 생김새는 바뀌지 않는다. `h-full`은 링크와 뿌리 둘 다에 있어야 한다 — 칸을
 * 채우는 것은 뿌리이고, 그 높이를 카드 내용에 넘기는 것은 링크다.
 */
export function JobCard({
  job,
  tracking,
  recommendation,
  variant = 'grid',
  ad,
  trackImpression = true,
  impressionSource,
}: JobCardProps) {
  const featured = variant === 'featured';
  const dday = computeDday(job.recruitmentType, job.recruitmentEndAt);
  const urgent = isDdayUrgent(job.recruitmentType, job.recruitmentEndAt);
  const closed = isRecruitmentClosed(job.recruitmentType, job.recruitmentEndAt, job.closedAt);
  const jobMajor = getJobMajor(job.id);
  const jobInfo = ad ? { ...toJobInfo(job), ...adParams(ad) } : toJobInfo(job);
  const adLabel = ad?.adLabel ? <AdLabel /> : null;
  const recommendationTitle = recommendation?.title.trim();
  const recommendationDescription = recommendation?.description.trim();
  const metaParts = [
    EMPLOYMENT_TYPE_LABELS[job.employmentType],
    jobMajor,
    EXPERIENCE_TYPE_LABELS[job.experienceType],
  ].filter((part): part is string => Boolean(part));
  // 모바일 `featured` 의 회색 작은 글. 직무는 id 로 시드 표를 찾는 `getJobMajor` 만 쓴다. 목록 응답이
  // 이미 주는 `jobField`·`jobRole` 은 쓰지 않는다(2026-10-12 배포 응답 12건 모두 값이 있었다). 표에 없는
  // 공고는 같은 자리에 고용형태·경력을 둔다.
  const roleLabel = jobMajor ?? metaParts.join(' · ');

  /*
   * 회사명 줄 오른쪽 끝이다(2026-11-05 사용자 시안). 회사명이 길면 회사명이 말줄임으로 줄고 배지는 줄지 않는다.
   */
  const deadlineBadge = dday ? (
    <Badge
      tone={urgent ? 'urgent' : 'main'}
      className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold"
    >
      {dday}
    </Badge>
  ) : closed ? (
    <Badge tone="neutral" className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold">
      {closedLabel('job')}
    </Badge>
  ) : isAlwaysOpen(job.recruitmentType, job.recruitmentEndAt) ? (
    <Badge tone="main" className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold">
      {alwaysOpenLabel('job')}
    </Badge>
  ) : null;

  /*
   * 등록 24시간 안이면 제목 앞에 주황 동그라미 `N` 을 붙인다(`isNewJob`, 2026-11-05 사용자 시안). 전에는 D-day 앞의
   * 초록 `NEW` 알약이었다.
   */
  const isNew = isNewJob(job.registeredAt);
  const newMark = isNew ? <NewJobMark className="relative -top-px mr-1 align-middle" /> : null;
  const hasRecommendation = Boolean(recommendationTitle || recommendationDescription);

  /**
   * 썸네일 → "회사명 · D-day" → "N 제목" → "고용형태 · 직무 · 경력 · 조회수"(2026-11-05 사용자 시안).
   * `grid` 의 전부이고 `featured` 의 md 이상 모양이다. 맨 아래 줄은 추천 박스가 없으면 `mt-auto` 로 같은 행의
   * 카드끼리 바닥을 맞춘다. 박스가 있는 `featured` 는 박스가 이미 `mt-auto` 라 두 번째를 두지 않는다.
   */
  const verticalBody = (
    <>
      <JobThumbnail
        companyName={job.companyName}
        coverImageUrl={job.coverImageUrl}
        logoUrl={job.logoUrl}
      />
      <div className="flex min-h-7 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1 text-sm font-bold text-gray-600">
          {adLabel}
          <span className="truncate">{job.companyName}</span>
        </p>
        {deadlineBadge}
      </div>
      <p className="line-clamp-2 break-keep text-pretty break-words text-sm font-bold text-gray-900 transition-colors group-hover:text-blue-500 md:text-base">
        {newMark}
        {job.title}
      </p>
      <div
        className={cn(
          'flex items-center justify-between gap-2 text-xs text-gray-400',
          !(featured && hasRecommendation) && 'mt-auto',
        )}
      >
        <span className="min-w-0 truncate">
          {metaParts.join(' · ')}
          {/*
           * 학력은 메타 줄 맨 끝이다(2026-12-01 PRD F1, 시안 6번). 기능 플래그 `job_card_education_level` 이 켜졌을 때만
           * 붙고, 고졸은 표기하지 않는다 — 규칙은 `JobEducationSegment` 와 `education-card-label.ts` 에 있다.
           * 같은 `truncate` 칸 안이라 길어져도 조회수는 줄지 않고 학력부터 말줄임된다.
           * `featured` 모바일의 회색 작은 글(`roleLabel`)에는 넣지 않는다 — 직무 한 줄이 우선이라 더 잘리지 않게 한다(PRD Q2).
           */}
          <JobEducationSegment
            educationLevel={job.educationLevel}
            withSeparator={metaParts.length > 0}
          />
        </span>
        <ViewCount count={job.viewCount} />
      </div>
    </>
  );

  const card = (
    <div className="relative h-full">
      <JobCardLink
        href={`/jobs/${job.id}`}
        className={featured ? FEATURED_LINK_CLASS : 'group flex h-full flex-col gap-2'}
        jobId={job.id}
        jobInfo={jobInfo}
        tracking={tracking}
        extraEvents={ad ? [adPostingClickEvent(ad, 'job', job.id)] : undefined}
        adClick={
          ad
            ? {
                exposureId: ad.adId,
                source: 'AD_CARD',
                target: { targetType: 'JOB', targetId: job.id },
              }
            : undefined
        }
      >
        {featured ? (
          <>
            <p className="line-clamp-3 break-keep text-pretty pr-8 text-sm font-bold break-words text-gray-900 transition-colors group-hover:text-blue-500 md:hidden">
              {newMark}
              {job.title}
            </p>
            <div className="mt-auto flex items-center gap-3 md:hidden">
              <CompanyLogo
                companyName={job.companyName}
                logoUrl={job.logoUrl}
                className="size-13 rounded-lg"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-xs text-gray-400">{roleLabel}</p>
                <p className="flex min-w-0 items-center gap-1 text-sm font-bold text-gray-900">
                  {adLabel}
                  <span className="truncate">{job.companyName}</span>
                </p>
              </div>
              {deadlineBadge}
            </div>
            <ViewCount count={job.viewCount} className="self-end md:hidden" />
            <div className="hidden md:contents">{verticalBody}</div>
          </>
        ) : (
          verticalBody
        )}
        {recommendationTitle || recommendationDescription ? (
          <div
            className={cn(
              'flex min-h-22 min-w-0 flex-col gap-0.5 rounded-lg bg-blue-00 px-3 py-2.5',
              featured && 'md:mt-auto',
            )}
          >
            {recommendationTitle ? (
              <p className="truncate text-xs font-bold text-blue-500">{recommendationTitle}</p>
            ) : null}
            {recommendationDescription ? (
              <p className="line-clamp-3 break-keep text-pretty text-xs break-words whitespace-pre-line text-gray-500">
                {recommendationDescription}
              </p>
            ) : null}
          </div>
        ) : null}
      </JobCardLink>
      {/* 카드뉴스 버튼은 어드민에게만 보인다. 없으면 북마크가 원래 자리(오른쪽 위 끝)에 남는다. */}
      <div
        className={
          featured ? FEATURED_ACTIONS_CLASS : 'absolute top-2 right-2 flex items-center gap-1'
        }
      >
        <BookmarkButton
          kind="jobs"
          id={job.id}
          bookmarked={job.bookmarked}
          scrapParams={{ ...jobInfo, click_location: 'card' }}
        />
        <CardNewsLinkButton jobId={job.id} variant="card" />
      </div>
    </div>
  );

  // 광고 카드는 광고 리포트의 노출(`IMPRESSION`, PRD 6.5)을, 일반 카드는 자리가 정해졌을 때 `CARD_IMPRESSION`(PRD 5.5)을 센다.
  // 광고 여부는 `cardImpressionEvent` 가 가른다. 공고 카드에는 GTM 노출 이벤트가 없어 그것만 보낸다.
  const adImpression: ContentEvent | null = ad
    ? {
        type: 'IMPRESSION',
        targetType: 'JOB',
        targetId: job.id,
        exposureId: ad.adId,
        source: 'AD_CARD',
      }
    : null;
  const contentEvent =
    cardImpressionEvent({
      targetType: 'JOB',
      targetId: job.id,
      source: impressionSource,
      isAd: Boolean(ad),
    }) ?? adImpression;
  return contentEvent ? (
    <ImpressionTracker active={trackImpression} contentEvent={contentEvent}>
      {card}
    </ImpressionTracker>
  ) : (
    card
  );
}
