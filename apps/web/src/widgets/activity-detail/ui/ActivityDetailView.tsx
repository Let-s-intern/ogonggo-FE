import Link from 'next/link';
import { Button, Card } from '@ogonggo/ui';
import { formatDeadline, recruitmentOf } from '@/entities/activity/model/recruitment';
import type { Activity } from '@/entities/activity/model/types';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
import { DdayBadge } from '@/shared/ui/DdayBadge';
import { DetailSidebarSection } from '@/shared/ui/DetailSidebarSection';
import { ChevronIcon } from '@/shared/ui/icons';
import { StickyApplyBar } from '@/shared/ui/StickyApplyBar';
import { ActivityDetailHtml } from './ActivityDetailHtml';
import { SimilarActivities } from './SimilarActivities';

const NO_VALUE = '정보 없음';

function formatPeriod(start: string | undefined, end: string | undefined): string {
  if (!start && !end) {
    return NO_VALUE;
  }
  return [start, end].map((date) => date?.replaceAll('-', '.') ?? '').join(' ~ ');
}

function InfoCell({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="break-keep text-sm font-semibold text-gray-900">{value ?? NO_VALUE}</p>
    </div>
  );
}

/**
 * 대외활동 상세. 순서와 2단 비율·여백은 부트캠프 상세(`BootcampDetailView`)와 같다.
 */
export function ActivityDetailView({ activity }: { activity: Activity }) {
  const recruitment = recruitmentOf(activity);
  const applyHref = activity.applyUrl ?? activity.homepageUrl ?? activity.sourceUrl;
  const hasBodyImage = Boolean(activity.detailHtml && /<img\b/i.test(activity.detailHtml));

  return (
    <div className="flex w-full max-w-page flex-col gap-4">
      <Link
        href="/activities"
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ChevronIcon direction="left" className="h-4 w-4" />
        대외활동 목록
      </Link>
      <Card className="bg-gray-50 p-4 md:p-8">
        <div className="flex items-center gap-3">
          {activity.logoUrl ? (
            <CompanyLogo
              companyName={activity.host}
              logoUrl={activity.logoUrl}
              className="h-10 w-10 shrink-0 md:h-16 md:w-16"
            />
          ) : null}
          <div>
            <p className="font-bold text-gray-900">{activity.host}</p>
            <p className="text-sm text-gray-500">대외활동 · {activity.category}</p>
          </div>
        </div>
        <h1 className="mt-4 text-xl font-bold text-gray-900 md:mt-6 md:text-3xl">
          {activity.title}
        </h1>
        <hr className="my-4 border-gray-200 md:my-6" />
        <div className="flex items-center gap-3 text-sm">
          <DdayBadge {...recruitment} />
          <span className="text-gray-500">{formatDeadline(activity)}</span>
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,739fr)_minmax(0,323fr)] lg:gap-15">
        <div className="flex flex-col gap-10">
          <div className="grid grid-cols-2 gap-x-8 gap-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
            <InfoCell
              label="접수 기간"
              value={formatPeriod(activity.recruitStart, activity.recruitEnd)}
            />
            <InfoCell
              label="활동 기간"
              value={formatPeriod(activity.activityStart, activity.activityEnd)}
            />
            <InfoCell label="참가 대상" value={activity.target} />
            <InfoCell label="활동 지역" value={activity.region} />
            <InfoCell label="활동 혜택" value={activity.benefits} />
            <InfoCell label="접수 방법" value={activity.applyMethod} />
            {activity.capacity ? <InfoCell label="모집 인원" value={activity.capacity} /> : null}
          </div>
          {activity.thumbnailUrl && !hasBodyImage ? (
            <div className="px-[17px]">
              <img
                src={activity.thumbnailUrl}
                alt={activity.title}
                className="w-full rounded-lg border border-gray-100 object-contain"
              />
            </div>
          ) : null}
          {activity.detailHtml ? (
            <section className="px-[17px]">
              <h2 className="mb-4 text-lg font-bold text-gray-900">상세 내용</h2>
              <ActivityDetailHtml html={activity.detailHtml} />
            </section>
          ) : (
            <Button asChild variant="secondary" className="w-full">
              <a href={activity.sourceUrl} target="_blank" rel="noopener noreferrer">
                상세 모집요강 보기
              </a>
            </Button>
          )}
          <p className="px-[17px] text-sm text-gray-500">
            모집 내용은 주최사 사정으로 바뀔 수 있어요. 지원하기 전에 주최사 공고를 확인해 주세요.
            <br />
            출처:{' '}
            <a
              href={activity.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-gray-700"
            >
              링커리어 원문
            </a>
          </p>
        </div>
        <aside className="flex flex-col gap-6">
          <StickyApplyBar
            summary={
              <>
                <span>{formatDeadline(activity)}</span>
                <DdayBadge {...recruitment} />
              </>
            }
          >
            <div className="flex">
              <Button asChild className="flex-1">
                <a href={applyHref} target="_blank" rel="noopener noreferrer">
                  신청하러 가기
                </a>
              </Button>
            </div>
          </StickyApplyBar>
          <DetailSidebarSection>
            <SimilarActivities activity={activity} />
          </DetailSidebarSection>
        </aside>
      </div>
    </div>
  );
}
