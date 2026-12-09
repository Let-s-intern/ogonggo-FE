import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createSalesLeadTimelineNote,
  deleteSalesLeadTimelineNote,
  replaceSalesLeadTimelineNote,
  type AdminSalesTimelineNoteRequest,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 타임라인 메모(리드·고객사 공용, 백엔드 LC-3704). 한 사람의 컨택 기록(`RECORD`)·다음 일정(`SCHEDULED`)·단계 변경 이력
 * (`STAGE_CHANGE`)이 한 줄에 쌓인다. 리드와 고객사가 한 표로 합쳐져 경로는 리드 경로 하나다.
 *
 * 메모를 바꾸면 마지막 컨택일·다음 일정이 목록 칸에서도 달라지므로 리드·고객사 화면 전체를 다시 읽는다.
 */
const INVALIDATE_KEY = ['admin', 'sales-leads'] as const;

/** `salesDealId` 는 붙일 딜(선택)이다. BE 스펙에 아직 없는 손 필드라 생성 요청 타입에 더해 둔다. `null` 이면 뗀다. */
export type TimelineNoteInput = AdminSalesTimelineNoteRequest & { salesDealId?: number | null };

function useTimelineMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: INVALIDATE_KEY }),
  });
}

export function useCreateTimelineNote(salesLeadId: number) {
  return useTimelineMutation((body: TimelineNoteInput) =>
    unwrapData(createSalesLeadTimelineNote(salesLeadId, body)),
  );
}

/** 수정은 날짜·채널·내용을 통째로 바꾼다. 구분(`type`)은 원래 값을 그대로 보낸다(서버 규칙). */
export function useReplaceTimelineNote(salesLeadId: number) {
  return useTimelineMutation(({ noteId, ...body }: TimelineNoteInput & { noteId: number }) =>
    unwrapData(replaceSalesLeadTimelineNote(salesLeadId, noteId, body)),
  );
}

export function useDeleteTimelineNote(salesLeadId: number) {
  return useTimelineMutation((noteId: number) => deleteSalesLeadTimelineNote(salesLeadId, noteId));
}
