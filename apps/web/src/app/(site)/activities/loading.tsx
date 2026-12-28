import { ListPageSkeleton } from '@/shared/ui/ListPageSkeleton';
import { ForBusinessBanner } from '@/widgets/for-business-banner';

/** 부트캠프 목록의 로딩 화면과 같다. 카드 수는 한 쪽(12장)이다. */
export default function Loading() {
  return (
    <main className="ogonggo-fallback flex min-h-screen flex-col items-center bg-white">
      <ListPageSkeleton cardCount={12} footer={<ForBusinessBanner />} />
    </main>
  );
}
