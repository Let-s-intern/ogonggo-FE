import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  changeSalesLeadKind,
  changeSalesLeadStage,
  getSalesLead,
  replaceSalesLead,
} from '@ogonggo/api/src/admin';
import type { LeadMoveChange } from '@/entities/sales-deal/model/leadKanban';
import {
  type SalesLeadBulkResult,
  changeSalesLeadsOneByOne,
} from '@/entities/sales-lead/api/useSalesLeads';
import { SALES_LEADS_QUERY_KEY } from '@/entities/sales-option/api/useSalesOptionMutations';
import { patchCustomFields } from '@/entities/sales-table/api/useSalesTable';
import { toReplaceRequest, valuesFrom } from '@/features/sales-lead-form';
import { unwrapData } from '@/shared/api/unwrapData';

/** 한 행에 바꿀 값을 저장한다. 경로는 리드 칸반의 카드 옮기기(`useMoveLeadCard`)와 같다. */
async function saveChange(salesLeadId: number, change: LeadMoveChange): Promise<unknown> {
  switch (change.kind) {
    case 'stage':
      return unwrapData(changeSalesLeadStage(salesLeadId, { stageOptionId: change.stageOptionId }));
    case 'leadKind':
      return unwrapData(changeSalesLeadKind(salesLeadId, { kind: change.value }));
    case 'replace': {
      const detail = await unwrapData(getSalesLead(salesLeadId));
      if (!detail) throw new Error('리드·고객사를 찾을 수 없습니다.');
      return unwrapData(
        replaceSalesLead(
          salesLeadId,
          toReplaceRequest({ ...valuesFrom(detail), [change.field]: change.value }),
        ),
      );
    }
    case 'custom':
      return patchCustomFields(salesLeadId, change.values);
  }
}

/**
 * 리드 표에서 고른 여러 행의 한 칸을 같은 값으로 바꾼다(2026-12-17 사용자). 단계·구분·담당자·카테고리·첫 연락 수단·리드 표
 * 사용자 열을 바꿀 수 있다.
 *
 * 백엔드에 일괄 변경 API 가 없어 행마다 차례로 부른다(`changeSalesLeadsOneByOne`, 한 번에 500건까지). 단계는 행마다
 * `PATCH .../stage` 라 그 리드 타임라인에 상태변경 메모가 남는다. 담당자·카테고리·첫 연락 수단은 단일 칸 PATCH 가 없어 상세를
 * 새로 읽어 그 칸만 바꿔 통째로 보낸다(PUT). 사용자 열은 `PATCH .../custom-fields` 로 그 키만 합친다.
 *
 * `progress` 는 도는 동안 끝낸 수와 전체 수다. 한 행이 실패해도 끝까지 돌고, 결과에 실패한 행 id 와 이유가 남는다. 끝나면
 * 성공·실패와 상관없이 리드·고객사 쿼리를 한 번 다시 읽는다(앞의 행은 이미 바뀌었다).
 */
export function useBulkChangeSalesLeads() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const run = async (
    salesLeadIds: readonly number[],
    change: LeadMoveChange,
  ): Promise<SalesLeadBulkResult> => {
    const total = salesLeadIds.length;
    setProgress({ done: 0, total });
    try {
      return await changeSalesLeadsOneByOne(
        salesLeadIds,
        (salesLeadId) => saveChange(salesLeadId, change),
        (done) => setProgress({ done, total }),
      );
    } finally {
      setProgress(null);
      await queryClient.invalidateQueries({ queryKey: SALES_LEADS_QUERY_KEY });
    }
  };

  return { run, progress, isPending: progress !== null };
}
