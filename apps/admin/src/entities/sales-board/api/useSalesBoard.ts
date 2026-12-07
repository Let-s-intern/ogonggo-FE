import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getSalesBoard,
  getSalesBoardCalendar,
  moveSalesBoardCard,
  type AdminSalesBoardResponse,
  type AdminSalesOptionRefResponse,
  type GetSalesBoardCalendarParams,
  type GetSalesBoardParams,
} from '@ogonggo/api/src/admin';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 세일즈 보드(`/api/v1/admin/sales-board`). 카드 하나가 리드·고객사 행 하나이고, 칸은 단계 옵션이다.
 *
 * 보드 쿼리는 리드·고객사 키(`['admin', 'sales-leads']`) 아래에 둔다. 카드는 행·타임라인 메모·계약을 읽어 서버가 그때 묶는
 * 값이라, 리드 상세·메모·옵션을 바꾸는 변경이 이미 무효화하는 그 키 아래에 있어야 보드도 함께 다시 읽힌다.
 */
const SALES_LEADS_KEY = ['admin', 'sales-leads'] as const;
const BOARD_CARDS_KEY = [...SALES_LEADS_KEY, 'board-cards'] as const;
const BOARD_CALENDAR_KEY = [...SALES_LEADS_KEY, 'board-calendar'] as const;

/**
 * 보드 필터. URL 쿼리 그대로라 모두 문자열이고 빈 문자열은 조건 없음이다. `kind` 는 `LEAD`·`CUSTOMER`,
 * `stageOptionId`·`sourceOptionId`·`categoryOptionId`·`managerUserId` 는 id 글자, `quarter` 는 `2026-Q4` 모양이다.
 */
export type SalesBoardFilters = {
  kind: string;
  stageOptionId: string;
  sourceOptionId: string;
  categoryOptionId: string;
  managerUserId: string;
  quarter: string;
  keyword: string;
};

/**
 * 값은 화면 선택지에서 오므로 스펙과 같다. 숫자도 URL 에는 글자로 실리므로 글자 그대로 넘긴다. 생성 함수의 URL 빌더는
 * 값을 `String()` 으로 싣는다.
 */
const toParams = <P>(filters: Record<string, string>) => omitEmpty(filters) as unknown as P;

/** 칸반·목록 보기의 카드와 칸. 쪽을 나누지 않고 한 번에 받는다. */
export function useSalesBoard(filters: SalesBoardFilters) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...BOARD_CARDS_KEY, filters],
    queryFn: () => unwrapData(getSalesBoard(toParams<GetSalesBoardParams>(filters))),
  });
}

/** 캘린더 보기. `from`·`to` 는 `YYYY-MM-DD`(당일 포함)이고 서버가 62일까지만 받는다. 필터는 칸반과 같다. */
export function useSalesBoardCalendar(params: SalesBoardFilters & { from: string; to: string }) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...BOARD_CALENDAR_KEY, params],
    queryFn: () => unwrapData(getSalesBoardCalendar(toParams<GetSalesBoardCalendarParams>(params))),
  });
}

/**
 * 카드를 다른 칸에 놓았을 때의 칸 옮기기. 서버가 단계를 바꾸고 상태변경 메모를 남긴다. 구분은 바뀌지 않는다.
 *
 * 카드는 놓자마자 새 칸으로 옮겨 보인다(낙관적). 카드의 단계 배지가 바로 새 이름을 쓰도록 놓은 칸의 단계(`{ id, name }`)를
 * 통째로 받는다. 칸 머리의 수·금액도 함께 옮긴다. 실패하면 옮기기 전 값으로 되돌리고, 끝나면 성공·실패와 상관없이 리드·
 * 고객사 키 전체를 다시 읽는다 — 상세의 타임라인과 목록의 단계도 바뀌었기 때문이다.
 */
export function useMoveSalesBoardCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      salesLeadId,
      stage,
    }: {
      salesLeadId: number;
      stage: AdminSalesOptionRefResponse;
    }) => unwrapData(moveSalesBoardCard(salesLeadId, { stageOptionId: stage.id })),
    onMutate: async ({ salesLeadId, stage }) => {
      // 읽는 중인 응답이 낙관적으로 바꾼 값을 덮지 않게 먼저 멈춘다.
      await queryClient.cancelQueries({ queryKey: BOARD_CARDS_KEY });
      const snapshot = queryClient.getQueriesData<AdminSalesBoardResponse>({
        queryKey: BOARD_CARDS_KEY,
      });
      queryClient.setQueriesData<AdminSalesBoardResponse>({ queryKey: BOARD_CARDS_KEY }, (board) =>
        board ? moveCard(board, salesLeadId, stage) : board,
      );
      return { snapshot };
    },
    onError: (_error, _variables, context) => {
      for (const [queryKey, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
  });
}

/** 카드 하나의 단계를 바꾸고 옮기기 전·후 칸의 수와 금액을 고친 새 응답. 카드가 없으면 그대로 준다. */
function moveCard(
  board: AdminSalesBoardResponse,
  salesLeadId: number,
  stage: AdminSalesOptionRefResponse,
): AdminSalesBoardResponse {
  const card = board.cards.find((item) => item.id === salesLeadId);
  if (!card || card.stage.id === stage.id) return board;
  const amount = card.contract?.amount ?? 0;
  return {
    ...board,
    columns: board.columns.map((column) =>
      column.stageOptionId === card.stage.id
        ? { ...column, count: column.count - 1, amount: column.amount - amount }
        : column.stageOptionId === stage.id
          ? { ...column, count: column.count + 1, amount: column.amount + amount }
          : column,
    ),
    cards: board.cards.map((item) => (item.id === salesLeadId ? { ...item, stage } : item)),
  };
}
