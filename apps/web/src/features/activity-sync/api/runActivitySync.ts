import { revalidatePath } from 'next/cache';
import {
  findIdsMissingContent,
  findSavedIds,
  markDuplicates,
  saveActivities,
} from '@/entities/activity/api/activityRepository';
import type { Activity } from '@/entities/activity/model/types';
import { detailUrl, listUrl, parseDetailOutcome, parseList } from '../lib/linkareer';
import { fillHostLogos } from './fillHostLogos';

/** 대외활동과 공모전에서 각각 읽는 쪽 수. 한 쪽이 20건이다. */
const LIST_PAGES = 5;
/** 상세를 동시에 받는 수. 링커리어 요청 제한에 걸리지 않게 작게 둔다. */
const CONCURRENCY = 2;
/** 연속으로 이 횟수만큼 실패하면 이번 실행을 멈추고 다음 주기에 이어서 받는다. */
const MAX_CONSECUTIVE_FAILURES = 5;
/** 새 상세를 받기 시작하는 시간의 한도. 넘으면 저장하고 끝낸다. 함수의 `maxDuration`(60초) 안에 들어야 한다. */
const TIME_BUDGET_MS = 40_000;
/** 로고 찾기까지 끝내는 시간. */
const LOGO_BUDGET_MS = 50_000;
const FETCH_TIMEOUT_MS = 10_000;

export interface ActivitySyncResult {
  ok: boolean;
  saved: number;
  failed: number;
  message: string;
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${url} ${response.status}`);
  }
  return response.text();
}

/**
 * 링커리어 대외활동·공모전 목록 앞쪽을 읽어, 아직 없거나 본문이 비어 있는 글의 상세(썸네일·본문 포함)를 받아 저장한다.
 * 수동 수집 화면(`/activities/sync`)과 Vercel Schedule(`schedules/activity-sync`)이 함께 쓴다.
 */
export async function runActivitySync(): Promise<ActivitySyncResult> {
  const started = Date.now();
  try {
    const ids = new Set<number>();
    for (let page = 1; page <= LIST_PAGES; page += 1) {
      // 쪽마다 번갈아 담아, 시간 한도에 걸려도 한 종류만 받는 일이 없게 한다.
      for (const kind of ['activity', 'contest'] as const) {
        for (const id of parseList(await fetchHtml(listUrl(page, kind)))) {
          ids.add(id);
        }
      }
    }
    if (ids.size === 0) {
      return {
        ok: false,
        saved: 0,
        failed: 0,
        message: '목록에서 글을 찾지 못했습니다. 페이지 구조가 바뀌었을 수 있습니다.',
      };
    }

    const [saved, missingContent] = await Promise.all([
      findSavedIds([...ids]),
      findIdsMissingContent(),
    ]);
    const queue = [...new Set([...[...ids].filter((id) => !saved.has(id)), ...missingContent])];
    const total = queue.length;
    const collected: Activity[] = [];
    let filtered = 0;
    let failed = 0;
    let consecutiveFailures = 0;

    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        while (
          Date.now() - started < TIME_BUDGET_MS &&
          consecutiveFailures < MAX_CONSECUTIVE_FAILURES
        ) {
          const id = queue.shift();
          if (!id) {
            return;
          }
          try {
            const outcome = parseDetailOutcome(await fetchHtml(detailUrl(id)), id);
            if (outcome.status === 'matched') {
              collected.push(outcome.activity);
              consecutiveFailures = 0;
            } else if (outcome.status === 'filtered') {
              filtered += 1;
              consecutiveFailures = 0;
            } else {
              failed += 1;
              consecutiveFailures += 1;
              console.error('대외활동 상세를 읽지 못함', id);
            }
          } catch (error) {
            failed += 1;
            consecutiveFailures += 1;
            console.error('대외활동 상세 요청 실패', id, error);
          }
        }
      }),
    );

    await saveActivities(collected);
    const duplicates = await markDuplicates();
    const logos = await fillHostLogos(started + LOGO_BUDGET_MS);
    try {
      revalidatePath('/activities');
    } catch {
      // Next 요청 컨텍스트 밖(스크립트 실행 등)에서는 무시한다.
    }
    return {
      ok: failed === 0,
      saved: collected.length,
      failed,
      message: `목록 ${ids.size}건 중 대상 ${total}건, 저장 ${collected.length}건, 제외 ${filtered}건, 실패 ${failed}건, 남음 ${queue.length}건, 겹치는 글 ${duplicates}건 숨김, 로고 ${logos}곳 추가`,
    };
  } catch (error) {
    console.error('대외활동 수집 실패', error);
    return {
      ok: false,
      saved: 0,
      failed: 0,
      message: '수집하지 못했습니다. 원인은 서버 로그에 있습니다.',
    };
  }
}
