import { ACTIVITY_API_FLAG } from '@ogonggo/api';
import { isFeatureEnabled } from '@/shared/api/featureFlag.server';
import { ActivityList, type ActivityListQuery } from '@/widgets/activity-list';
import { ForBusinessBanner } from '@/widgets/for-business-banner';
import { HomeBannerSlot } from '@/widgets/home-banner';
import { HomeHero } from '@/widgets/home-hero';

/** 대외활동·공모전 목록 화면. 부트캠프 목록(`BootcampListPage`)과 같은 레이아웃이다. 상단 배너는 첫 쪽에만 있다. */
export async function ActivityListPage(query: ActivityListQuery) {
  const showsBanner = query.page === 1 && (await isFeatureEnabled(ACTIVITY_API_FLAG));
  return (
    <main className="flex min-h-screen flex-col items-center bg-white">
      <HomeHero screen={query.tab === 'all' ? 'activities' : query.tab} />
      <div className="flex w-full max-w-page-padded flex-col items-center gap-10 px-5 py-10">
        {showsBanner ? <HomeBannerSlot placement="ACTIVITY_TOP" /> : null}
        <ActivityList {...query} />
        <div className="w-full">
          <ForBusinessBanner title="대외활동·공모전을 모집하고 계신가요?" kind="activities" />
        </div>
      </div>
    </main>
  );
}
