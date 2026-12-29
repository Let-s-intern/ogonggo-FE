import { Button, Card } from '@ogonggo/ui';
import { displayNames, KIND_LABELS } from '@/entities/activity/model/format';
import { formatDeadline, recruitmentOf } from '@/entities/activity/model/recruitment';
import type { Activity } from '@/entities/activity/model/types';
import { ActivityThumbnail } from '@/entities/activity/ui/ActivityThumbnail';
import { SharePostingButton, type SharePosting } from '@/features/share-posting';
import { DdayBadge } from '@/shared/ui/DdayBadge';
import { DetailSidebarSection } from '@/shared/ui/DetailSidebarSection';
import { ChevronIcon } from '@/shared/ui/icons';
import { ListReturnLink } from '@/shared/ui/ListReturnLink';
import { StickyApplyBar } from '@/shared/ui/StickyApplyBar';
import { ActivityInfoGrid } from './ActivityInfoGrid';
import { activitySections } from './activitySections';
import { SectionTabs } from './SectionTabs';
import { SimilarActivities } from './SimilarActivities';

/**
 * 대외활동·공모전 상세. 2단 비율·여백은 부트캠프 상세(`BootcampDetailView`)와 같다. 북마크는 백엔드에 대외활동이
 * 없어 그리지 않는다.
 */
export function ActivityDetailView({ activity }: { activity: Activity }) {
  const recruitment = recruitmentOf(activity);
  const kindLabel = KIND_LABELS[activity.kind];
  const applyHref = activity.applyUrl ?? activity.homepageUrl ?? activity.sourceUrl;
  const sections = activitySections(activity);
  const share: SharePosting = {
    kind: activity.kind === 'contest' ? 'contests' : 'activities',
    title: activity.title,
    organizationName: activity.host,
    logoUrl: activity.logoUrl,
    path: `/activities/${activity.id}`,
    recruitmentEndAt: activity.recruitEnd,
  };

  return (
    <div className="flex w-full max-w-page flex-col gap-4">
      <ListReturnLink
        kind="activities"
        fallback={`/activities?tab=${activity.kind}`}
        className="flex items-center gap-1 self-start text-sm text-gray-500 hover:text-gray-700"
      >
        <ChevronIcon direction="left" className="h-4 w-4" />
        {kindLabel} 목록
      </ListReturnLink>
      <Card className="flex items-start gap-4 bg-gray-50 p-4 md:gap-6 md:p-8">
        <div className="w-24 shrink-0 md:w-30">
          <ActivityThumbnail activity={activity} poster />
        </div>
        <div className="flex min-w-0 flex-col gap-2 md:gap-3">
          <p className="text-sm font-medium text-gray-800 md:text-base">{activity.host}</p>
          <h1 className="break-keep wrap-anywhere text-lg font-bold text-gray-900 md:text-3xl">
            {activity.title}
          </h1>
          <p className="text-sm text-gray-500">
            {[kindLabel, displayNames(activity.target), displayNames(activity.category)]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <DdayBadge {...recruitment} />
            <span className="text-gray-500">{formatDeadline(activity)}</span>
          </div>
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,739fr)_minmax(0,323fr)] lg:gap-15">
        <div className="flex min-w-0 flex-col gap-10">
          <ActivityInfoGrid activity={activity} />
          <SectionTabs sections={sections.map(({ id, title }) => ({ id, title }))} />
          {sections.map(({ id, title, content }) => (
            <section key={id} id={id} className="scroll-mt-20">
              <h2 className="mb-4 text-lg font-bold text-gray-900">{title}</h2>
              {content}
            </section>
          ))}
          <p className="text-sm text-gray-500">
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
        <aside className="flex min-w-0 flex-col gap-6">
          <StickyApplyBar
            summary={
              <>
                <span>{formatDeadline(activity)}</span>
                <DdayBadge {...recruitment} />
              </>
            }
          >
            <div className="flex gap-2 md:flex-col">
              <Button asChild className="flex-1 md:flex-none">
                <a href={applyHref} target="_blank" rel="noopener noreferrer">
                  지원하러 가기
                </a>
              </Button>
              <div className="md:hidden">
                <SharePostingButton posting={share} compact />
              </div>
              <div className="hidden md:block">
                <SharePostingButton posting={share} />
              </div>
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
