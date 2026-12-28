import type { Metadata } from 'next';
import { ActivitySyncForm } from '@/features/activity-sync';

export const metadata: Metadata = { title: '대외활동 수집', robots: { index: false } };

/** 이 화면에서 부른 서버 액션의 시간 한도(초)이기도 하다. */
export const maxDuration = 60;

/** 운영자가 대외활동 수집을 직접 돌리는 화면. 메뉴에는 없다. */
export default function Page() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <h1 className="text-xl font-bold text-gray-900">대외활동 수집</h1>
      <ActivitySyncForm needsKey={process.env.NODE_ENV !== 'development'} />
    </main>
  );
}
