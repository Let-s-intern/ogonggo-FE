import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminSalesBoardResponse } from '@ogonggo/api/src/admin';
import { httpClient } from '@ogonggo/api/src/lib/http-client';
import {
  type CustomFields,
  EMPTY_TABLE,
  type PropertyOption,
  type PropertyType,
  type SalesTable,
  type SalesTableProperty,
  type SalesTableView,
  newId,
} from '../model/types';

/**
 * 목록 표 문서와 행별 사용자 정의 값. 백엔드가 아직 없어 생성 함수가 없다. 목 핸들러(`mocks/admin/salesTable.ts`)가 계약이고,
 * 같은 `httpClient` 로 불러 인증·오류 처리는 생성 함수와 같다. 백엔드가 생기면 생성 함수로 바꾼다.
 */

const TABLE_KEY = ['admin', 'sales-table'] as const;
/** 보드 카드 쿼리(`entities/sales-board`). 사용자 정의 값을 바꾸면 이 캐시의 카드를 바로 고친다. */
const BOARD_CARDS_KEY = ['admin', 'sales-leads', 'board-cards'] as const;
/** 리드 상세 쿼리(`entities/sales-lead`). 상세의 속성 줄도 같은 값을 보여 함께 고친다. */
const detailKey = (salesLeadId: number) => ['admin', 'sales-leads', 'detail', salesLeadId] as const;
const TABLE_PATH = '/api/v1/admin/sales-board/table';

type Envelope<T> = { data: T };

const getTable = async () =>
  (await httpClient<Envelope<SalesTable | null>>(TABLE_PATH)).data ?? EMPTY_TABLE;

const putTable = async (table: SalesTable) =>
  (
    await httpClient<Envelope<SalesTable>>(TABLE_PATH, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(table),
    })
  ).data;

const patchCustomFields = async (salesLeadId: number, values: CustomFields) =>
  (
    await httpClient<Envelope<{ salesLeadId: number; customFields: CustomFields }>>(
      `/api/v1/admin/sales-leads/${salesLeadId}/custom-fields`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values }),
      },
    )
  ).data;

export function useSalesTable() {
  return useQuery({ queryKey: TABLE_KEY, queryFn: getTable });
}

/**
 * 표 문서를 통째로 저장한다. 컬럼 추가·필터 변경이 바로 보여야 해서 낙관적으로 바꾸고, 실패하면 되돌린다. 저장은 마지막
 * 상태 전체를 보내므로 연달아 바꿔도 마지막 요청이 이긴다.
 */
export function useSaveSalesTable() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: putTable,
    onMutate: async (table) => {
      await queryClient.cancelQueries({ queryKey: TABLE_KEY });
      const previous = queryClient.getQueryData<SalesTable>(TABLE_KEY);
      queryClient.setQueryData(TABLE_KEY, table);
      return { previous };
    },
    onError: (_error, _table, context) => {
      if (context?.previous) queryClient.setQueryData(TABLE_KEY, context.previous);
    },
  });
}

type BoardWithCustomFields = Omit<AdminSalesBoardResponse, 'cards'> & {
  cards: (Omit<AdminSalesBoardResponse['cards'][number], 'customFields'> & {
    customFields?: CustomFields | null;
  })[];
};

/**
 * 표 문서를 고치는 일들. 목록 표와 상세가 같은 규칙으로 컬럼을 더하고 고치고 지운다. 컬럼을 지우면 뷰의 순서·숨김·정렬·
 * 필터·폭에서도 그 컬럼을 뺀다. 행에 남은 값은 지우지 않는다(정의에 없는 키는 읽지 않는다).
 */
export function useSalesTableEditor(onError: (error: unknown) => void) {
  const { data: table = EMPTY_TABLE } = useSalesTable();
  const save = useSaveSalesTable();
  const queryClient = useQueryClient();
  // 연달아 고칠 때 앞의 낙관적 저장을 덮지 않게 늘 캐시의 최신 문서에서 시작한다.
  const latest = () => queryClient.getQueryData<SalesTable>(TABLE_KEY) ?? table;
  const commit = (next: SalesTable) => save.mutate(next, { onError });

  const saveView = (view: SalesTableView) => commit({ ...latest(), view });
  const addProperty = (name: string, type: PropertyType) => {
    const current = latest();
    const property: SalesTableProperty = {
      id: newId('c'),
      name,
      type,
      ...(type === 'select' || type === 'multiSelect' ? { options: [] } : {}),
    };
    commit({ ...current, properties: [...current.properties, property] });
    return property;
  };
  const changeProperty = (property: SalesTableProperty) => {
    const current = latest();
    commit({
      ...current,
      properties: current.properties.map((item) => (item.id === property.id ? property : item)),
    });
  };
  const deleteProperty = (id: string) => {
    const { properties, view } = latest();
    const { [id]: _removed, ...widths } = view.widths ?? {};
    commit({
      properties: properties.filter((item) => item.id !== id),
      view: {
        order: view.order.filter((key) => key !== id),
        hidden: view.hidden.filter((key) => key !== id),
        sorts: view.sorts.filter((sort) => sort.key !== id),
        filters: view.filters.filter((filter) => filter.key !== id),
        widths,
      },
    });
  };
  const createOption = (propertyId: string, name: string): PropertyOption => {
    const option = { id: newId('o'), name };
    const property = latest().properties.find((item) => item.id === propertyId);
    if (property) changeProperty({ ...property, options: [...(property.options ?? []), option] });
    return option;
  };

  return { table, saveView, addProperty, changeProperty, deleteProperty, createOption };
}

/**
 * 행 하나의 사용자 정의 값 합치기. 키는 컬럼 id 이고 `null` 은 그 값을 지운다. 칸이 바로 바뀌어 보이도록 보드 카드 캐시와
 * 그 행의 상세 캐시를 낙관적으로 고치고, 실패하면 되돌린다. 다른 칸은 바뀌지 않아 다시 읽지 않는다.
 */
export function useUpdateCustomFields() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ salesLeadId, values }: { salesLeadId: number; values: CustomFields }) =>
      patchCustomFields(salesLeadId, values),
    onMutate: async ({ salesLeadId, values }) => {
      await queryClient.cancelQueries({ queryKey: BOARD_CARDS_KEY });
      const snapshot = queryClient.getQueriesData<BoardWithCustomFields>({
        queryKey: BOARD_CARDS_KEY,
      });
      queryClient.setQueriesData<BoardWithCustomFields>({ queryKey: BOARD_CARDS_KEY }, (board) =>
        board
          ? {
              ...board,
              cards: board.cards.map((card) =>
                card.id === salesLeadId
                  ? { ...card, customFields: merge(card.customFields ?? {}, values) }
                  : card,
              ),
            }
          : board,
      );
      const detail = queryClient.getQueryData(detailKey(salesLeadId));
      queryClient.setQueryData<{ customFields?: CustomFields | null } | undefined>(
        detailKey(salesLeadId),
        (current) =>
          current
            ? { ...current, customFields: merge(current.customFields ?? {}, values) }
            : current,
      );
      return { snapshot, detail };
    },
    onError: (_error, { salesLeadId }, context) => {
      for (const [queryKey, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      queryClient.setQueryData(detailKey(salesLeadId), context?.detail);
    },
  });
}

function merge(current: CustomFields, values: CustomFields): CustomFields {
  const next = { ...current };
  for (const [key, value] of Object.entries(values)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}
