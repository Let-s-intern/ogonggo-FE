import { cache } from 'react';
import {
  listPublicFeatureFlags,
  type SuccessResponseUserFeatureFlagListResponse,
} from '@ogonggo/api';

/** 서버가 플래그 목록을 서버마다 30초 둔다(`useFeatureFlag` 와 같은 값). 같은 시간만큼 다시 받지 않는다. */
const FLAG_CACHE: RequestInit = { next: { revalidate: 30 } };

/** 한 요청 안에서는 목록을 한 번만 받는다. 받지 못하면 빈 목록이다. */
const fetchFeatureFlags = cache(async () => {
  try {
    const body = (await listPublicFeatureFlags(
      FLAG_CACHE,
    )) as unknown as SuccessResponseUserFeatureFlagListResponse;
    return body.data?.items ?? [];
  } catch {
    return [];
  }
});

/**
 * 서버 컴포넌트에서 기능 플래그가 켜져 있는지. 읽지 못했을 때와 목록에 없는 key 는 꺼짐이다(`useFeatureFlag` 와 같은 규칙).
 * 서버에서 정하므로 켜진 화면이 꺼졌다가 나타나는 깜빡임이 없다.
 */
export async function isFeatureEnabled(key: string): Promise<boolean> {
  const flags = await fetchFeatureFlags();
  return flags.find((flag) => flag.key === key)?.enabled === true;
}
