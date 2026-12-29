import { ActivityList, type ActivityListQuery } from '@/widgets/activity-list';
import { ForBusinessBanner } from '@/widgets/for-business-banner';
import { HomeHero } from '@/widgets/home-hero';

/** 대외활동·공모전 목록 화면. 부트캠프 목록(`BootcampListPage`)과 같은 레이아웃이고, 광고 배너 자리는 없다. */
export function ActivityListPage(query: ActivityListQuery) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-white">
      <HomeHero screen={query.tab === 'all' ? 'activities' : query.tab} />
      <div className="flex w-full max-w-page-padded flex-col items-center gap-10 px-5 py-10">
        <ActivityList {...query} />
        <div className="w-full">
          <ForBusinessBanner title="대외활동·공모전을 모집하고 계신가요?" />
        </div>
      </div>
    </main>
  );
}
