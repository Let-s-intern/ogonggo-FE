'use client';

import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  listPublicFeatureFlags,
  type SuccessResponseUserFeatureFlagListResponse,
} from '@ogonggo/api';

/** 서버가 플래그 목록을 서버마다 30초 둔다. 같은 시간만큼 다시 받지 않는다. */
const STALE_MS = 30_000;

const subscribeNothing = () => () => {};

/**
 * 기능 플래그가 켜져 있는지. 읽는 동안, 읽지 못했을 때, 목록에 없는 key 는 모두 꺼짐이다. 켜졌다가 사라지는 깜빡임을
 * 만들지 않으려는 것이다. 브라우저에서 읽으므로 첫 렌더는 늘 꺼짐이다.
 *
 * 하이드레이션 중에는 목록을 이미 받아 두었어도 꺼짐을 돌려준다. 늦게 흘러오는 `Suspense` 조각(공고 상세 `기업 정보` 탭의
 * 공고 카드)은 그 사이 목록을 받은 뒤 하이드레이션되어, 그대로 읽으면 서버 HTML(꺼짐)과 달라 하이드레이션이 깨진다.
 *
 * 로그인이 필요 없는 공개 목록(`GET /api/v1/feature-flags`)이다. 생성 함수는 봉투를 감싸 돌려준다고 선언하지만 실제로는
 * 본문인 봉투 그대로다(`useMyAccount.ts` 와 같은 사정). `apps/business` 의 같은 이름 훅과 같은 방식이다.
 */
export function useFeatureFlag(key: string): boolean {
  const { data } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      const body =
        (await listPublicFeatureFlags()) as unknown as SuccessResponseUserFeatureFlagListResponse;
      return body.data?.items ?? [];
    },
    staleTime: STALE_MS,
  });
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  return hydrated && data?.find((flag) => flag.key === key)?.enabled === true;
}
