import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getWork24WorkStudyCollection,
  replaceWork24WorkStudyCollection,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';

const WORK24_WORK_STUDY_COLLECTION_KEY = ['admin', 'work24-work-study-collection'] as const;

/** 고용24 일학습병행 수집이 켜져 있는지. 수집 직군 설정과 따로 움직인다. */
export function useWork24WorkStudyCollection() {
  return useQuery({
    queryKey: WORK24_WORK_STUDY_COLLECTION_KEY,
    queryFn: () => unwrapData(getWork24WorkStudyCollection()),
  });
}

/**
 * 일학습병행 수집을 켜거나 끈다. 서버가 스케줄 작업의 켜짐 여부를 바로 바꾸고, 다음 수집 회차부터 쓰인다.
 *
 * 성공하면 서버에 저장된 값으로 조회 캐시를 맞춘다 — 다시 받는 동안 토글이 이전 값으로 돌아가 보이지 않게 한다.
 */
export function useReplaceWork24WorkStudyCollection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => unwrapData(replaceWork24WorkStudyCollection({ enabled })),
    onSuccess: (saved) => {
      if (saved) {
        queryClient.setQueryData(WORK24_WORK_STUDY_COLLECTION_KEY, saved);
      }
      void queryClient.invalidateQueries({ queryKey: WORK24_WORK_STUDY_COLLECTION_KEY });
    },
  });
}
