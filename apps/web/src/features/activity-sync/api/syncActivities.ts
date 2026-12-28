'use server';

import { runActivitySync } from './runActivitySync';

export interface SyncState {
  ok: boolean;
  message: string;
}

/**
 * 서버 액션은 주소만 알면 누구나 부를 수 있어 키를 확인한다. 개발 서버는 키 없이 받고, 배포에 키가 설정되지
 * 않았으면 아무도 부를 수 없다.
 */
function isAllowed(key: FormDataEntryValue | null): boolean {
  if (process.env.NODE_ENV === 'development') {
    return true;
  }
  const expected = process.env.OGONGGO_FE_WEB_ACTIVITY_SYNC_KEY;
  return Boolean(expected) && key === expected;
}

/** 링커리어 대외활동 목록 앞쪽을 읽어, 아직 없거나 본문이 비어 있는 글의 상세를 받아 저장한다. */
export async function syncActivities(_: SyncState | null, formData: FormData): Promise<SyncState> {
  if (!isAllowed(formData.get('key'))) {
    return { ok: false, message: '수집 키가 맞지 않습니다.' };
  }
  return runActivitySync();
}
