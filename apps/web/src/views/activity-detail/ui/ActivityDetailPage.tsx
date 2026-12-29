import type { Activity } from '@/entities/activity/model/types';
import { DetailSidebarSection } from '@/shared/ui/DetailSidebarSection';
import { ActivityDetailView } from '@/widgets/activity-detail';
import { ForBusinessBanner } from '@/widgets/for-business-banner';

/** 대외활동 상세 화면. 바깥 레이아웃은 부트캠프 상세(`BootcampDetailPage`)와 같다. */
export function ActivityDetailPage({ activity }: { activity: Activity }) {
  return (
    <main className="flex min-h-screen flex-col items-center gap-10 bg-white px-5 pt-4 pb-40 md:py-10">
      <ActivityDetailView activity={activity} />
      <div className="w-full max-w-page">
        <DetailSidebarSection>
          <ForBusinessBanner title="대외활동·공모전을 모집하고 계신가요?" />
        </DetailSidebarSection>
      </div>
    </main>
  );
}
