import { handleSchedule } from '@vercel/schedules';
import { runActivitySync } from '@/features/activity-sync/api/runActivitySync';

export const maxDuration = 60;

/**
 * Vercel Schedules 가 주기적으로 호출하는 대외활동 자동 수집 핸들러.
 * `apps/web/vercel.json` 의 `schedules["activity-sync"]` 에서 3시간마다(KST) 실행된다.
 */
export const POST = handleSchedule(async (metadata) => {
  const result = await runActivitySync();
  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} scheduledAt=${metadata.scheduledAt.toISOString()} ${result.message}`,
  );
  if (!result.ok && result.saved === 0) {
    throw new Error(result.message);
  }
});
