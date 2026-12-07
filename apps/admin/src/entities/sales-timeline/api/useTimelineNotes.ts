import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createCustomerTimelineNote,
  createSalesLeadTimelineNote,
  deleteCustomerTimelineNote,
  deleteSalesLeadTimelineNote,
  replaceCustomerTimelineNote,
  replaceSalesLeadTimelineNote,
  type AdminSalesTimelineNoteRequest,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 타임라인 메모(리드·고객사 공용, 백엔드 LC-3704). 한 사람의 컨택 기록(`RECORD`)·다음 일정(`SCHEDULED`)·단계 변경 이력
 * (`STAGE_CHANGE`)이 한 줄에 쌓인다. 리드와 고객사는 경로만 다르고 요청·응답이 같다.
 *
 * 메모를 바꾸면 마지막 컨택일·다음 일정이 목록 칸에서도 달라지므로 리드와 고객사 화면 전체를 다시 읽는다.
 */
export type TimelineTarget = { targetType: 'SALES_LEAD' | 'CUSTOMER'; targetId: number };

const INVALIDATE_KEYS = [
  ['admin', 'sales-leads'],
  ['admin', 'customers'],
] as const;

export type TimelineNoteInput = AdminSalesTimelineNoteRequest;

function useTimelineMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all(INVALIDATE_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

export function useCreateTimelineNote(target: TimelineTarget) {
  return useTimelineMutation((body: TimelineNoteInput) =>
    unwrapData(
      target.targetType === 'SALES_LEAD'
        ? createSalesLeadTimelineNote(target.targetId, body)
        : createCustomerTimelineNote(target.targetId, body),
    ),
  );
}

/** 수정은 날짜·채널·내용을 통째로 바꾼다. 구분(`type`)은 원래 값을 그대로 보낸다(서버 규칙). */
export function useReplaceTimelineNote(target: TimelineTarget) {
  return useTimelineMutation(({ noteId, ...body }: TimelineNoteInput & { noteId: number }) =>
    unwrapData(
      target.targetType === 'SALES_LEAD'
        ? replaceSalesLeadTimelineNote(target.targetId, noteId, body)
        : replaceCustomerTimelineNote(target.targetId, noteId, body),
    ),
  );
}

export function useDeleteTimelineNote(target: TimelineTarget) {
  return useTimelineMutation((noteId: number) =>
    target.targetType === 'SALES_LEAD'
      ? deleteSalesLeadTimelineNote(target.targetId, noteId)
      : deleteCustomerTimelineNote(target.targetId, noteId),
  );
}
