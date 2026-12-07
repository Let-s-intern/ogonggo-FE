import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createSalesOption,
  deleteSalesOption,
  replaceSalesOptionOrder,
  updateSalesOption,
  type CreateAdminSalesOptionRequest,
  type ReplaceAdminSalesOptionOrderRequest,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 옵션 목록 캐시. `useSalesOptions` 의 키와 같아야 한다 — 그 파일이 키를 내보내지 않아 같은 값을 여기 둔다.
 */
export const SALES_OPTIONS_QUERY_KEY = ['admin', 'sales-options'] as const;

/**
 * 리드·고객사 목록·상세·타임라인과 세일즈 보드(카드·캘린더). 행·카드·메모가 옵션 이름(`{ id, name }`)을 함께 받고 보드
 * 칸이 단계 옵션이라, 옵션을 바꾸면 다시 읽는다. 보드 쿼리도 이 키 아래에 있다(`entities/sales-board`).
 */
export const SALES_LEADS_QUERY_KEY = ['admin', 'sales-leads'] as const;

/**
 * 성공하든 실패하든 옵션 목록을 다시 읽는 변경. 실패해도 다시 읽는 것은 다른 사람이 그사이 옵션을 더하거나 지워 순서
 * 변경이 어긋났거나(`SALES_OPTION_ORDER_MISMATCH`), 쓰는 수가 달라졌을 수 있어서다. 목록을 다시 읽어야 다음 시도가 맞는다.
 *
 * 옵션 목록은 기다린 뒤에 끝낸다. 끝나기 전에는 변경이 진행 중으로 남아 화면이 버튼을 막고 있으므로, 낡은 목록으로 순서를
 * 한 번 더 바꾸는 일이 없다. 보드와 리드 화면은 기다리지 않는다 — 모달 밖이라 늦게 따라와도 되고, 기다리면 버튼이 오래
 * 막힌다. 성공했을 때만 다시 읽는다. 실패한 변경은 그 화면의 값을 바꾸지 않았다.
 */
function useSalesOptionMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_LEADS_QUERY_KEY });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SALES_OPTIONS_QUERY_KEY }),
  });
}

/** 추가. 그 종류의 맨 뒤에 붙는다. 이름은 서버가 앞뒤 공백을 지우고 1~30자, 같은 종류에 같은 이름이면 409 다. */
export function useCreateSalesOption() {
  return useSalesOptionMutation((body: CreateAdminSalesOptionRequest) =>
    unwrapData(createSalesOption(body)),
  );
}

/** 이름 수정. 고정 첫 단계(시작 전)도 이름은 바꿀 수 있다. 옛 상태변경 메모는 그때의 이름 글자를 그대로 둔다. */
export function useRenameSalesOption() {
  return useSalesOptionMutation(({ id, name }: { id: number; name: string }) =>
    unwrapData(updateSalesOption(id, { name })),
  );
}

/** 순서 변경. 그 종류의 지우지 않은 id 를 모두 새 순서로 보낸다. 고정 첫 단계는 맨 앞이어야 한다. */
export function useReorderSalesOptions() {
  return useSalesOptionMutation((body: ReplaceAdminSalesOptionOrderRequest) =>
    unwrapData(replaceSalesOptionOrder(body)),
  );
}

/** 소프트 삭제. 쓰는 카드나 메모가 있으면 409, 고정 첫 단계면 400 으로 서버가 막는다. */
export function useDeleteSalesOption() {
  return useSalesOptionMutation((id: number) => unwrapData(deleteSalesOption(id)));
}
