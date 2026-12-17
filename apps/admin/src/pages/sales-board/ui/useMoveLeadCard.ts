import { useState } from 'react';
import type { LeadMoveChange } from '@/entities/sales-deal/model/leadKanban';
import {
  useChangeSalesLeadKindById,
  useChangeSalesLeadStageById,
  useReplaceSalesLeadFromDetail,
} from '@/entities/sales-lead/api/useSalesLeads';
import { useUpdateCustomFields } from '@/entities/sales-table/api/useSalesTable';
import { toReplaceRequest, valuesFrom } from '@/features/sales-lead-form';

/**
 * 리드 칸반에서 카드를 다른 칸에 놓았을 때 저장한다(2026-12-17 사용자). 기준마다 경로가 다르다(`leadMoveChange`).
 * - 단계 `PATCH /sales-leads/{id}/stage`, 구분 `PATCH .../kind`
 * - 담당자·카테고리·첫 연락 수단은 단일 칸 PATCH 가 없어 상세를 새로 읽고 그 칸만 바꿔 통째로 보낸다(PUT). 리드 표의 칸 고치기와
 *   같은 규칙(`valuesFrom`·`toReplaceRequest`)이라 다른 칸과 추가 연락수단은 그대로 남는다. 다른 사람이 그사이 같은 행을
 *   고쳤으면 마지막 저장이 이긴다(사용자 결정).
 * - 리드 표 속성 `PATCH .../custom-fields`. 보드 카드 캐시를 낙관적으로 고친다(`useUpdateCustomFields`).
 *
 * 앞의 셋은 성공하면 리드·고객사 쿼리를 다시 읽고, 다시 읽기가 끝나야 `move` 가 풀린다. 부르는 쪽은 그동안 카드를 놓은 칸에
 * 보여 둔다. 실패는 던지지 않고 `error` 에 남기며, 다음 옮기기가 지운다.
 */
export function useMoveLeadCard() {
  const changeStage = useChangeSalesLeadStageById();
  const changeKind = useChangeSalesLeadKindById();
  const replace = useReplaceSalesLeadFromDetail();
  const updateCustom = useUpdateCustomFields();
  const [error, setError] = useState<unknown>(null);

  const save = (salesLeadId: number, change: LeadMoveChange): Promise<unknown> => {
    switch (change.kind) {
      case 'stage':
        return changeStage.mutateAsync({ salesLeadId, stageOptionId: change.stageOptionId });
      case 'leadKind':
        return changeKind.mutateAsync({ salesLeadId, kind: change.value });
      case 'replace':
        return replace.mutateAsync({
          salesLeadId,
          toBody: (detail) =>
            toReplaceRequest({ ...valuesFrom(detail), [change.field]: change.value }),
        });
      case 'custom':
        return updateCustom.mutateAsync({ salesLeadId, values: change.values });
    }
  };

  const move = async (salesLeadId: number, change: LeadMoveChange) => {
    setError(null);
    try {
      await save(salesLeadId, change);
    } catch (cause) {
      setError(cause);
    }
  };

  return { move, error };
}
