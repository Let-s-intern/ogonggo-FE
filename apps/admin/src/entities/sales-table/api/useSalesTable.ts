import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type AdminSalesBoardCardResponse,
  type AdminSalesBoardResponse,
  type AdminSalesBoardTableRequestView,
  type AdminSalesBoardTableResponse,
  type AdminSalesLeadCustomFieldsRequestValues,
  type AdminSalesLeadDetailResponse,
  getSalesBoardTable,
  replaceSalesBoardTable,
  updateSalesLeadCustomFields,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';
import {
  type CustomFields,
  EMPTY_TABLE,
  type PropertyOption,
  type PropertyType,
  type SalesTable,
  type SalesTableProperty,
  type SalesTableView,
  newId,
  parseView,
} from '../model/types';

/**
 * 목록 표 문서(`GET·PUT /api/v1/admin/sales-board/table`)와 행별 사용자 정의 값(`PATCH .../custom-fields`).
 *
 * 생성 타입은 `view`·`customFields` 의 값을 객체로 적는다(스펙이 `additionalProperties: {type: object}`). 실제 값은 뷰
 * 설정과 글자·숫자·참거짓·배열이라, 보내거나 캐시에 넣을 때 생성 타입으로 맞추는 일을 `toWire` 한 곳에 둔다. 읽을 때는
 * `parseView`·`customValue` 가 모양을 다시 본다.
 */

const TABLE_KEY = ['admin', 'sales-table'] as const;
/** 보드 카드 쿼리(`entities/sales-board`). 사용자 정의 값을 바꾸면 이 캐시의 카드를 바로 고친다. */
const BOARD_CARDS_KEY = ['admin', 'sales-leads', 'board-cards'] as const;
/** 리드 상세 쿼리(`entities/sales-lead`). 상세의 속성 줄도 같은 값을 보여 함께 고친다. */
const detailKey = (salesLeadId: number) => ['admin', 'sales-leads', 'detail', salesLeadId] as const;

const toWire = <T>(value: SalesTableView | CustomFields) => value as unknown as T;

const fromResponse = (table: AdminSalesBoardTableResponse | undefined): SalesTable =>
  table ? { properties: table.properties, view: parseView(table.view) } : EMPTY_TABLE;

const getTable = async () => fromResponse(await unwrapData(getSalesBoardTable()));

const putTable = async ({ properties, view }: SalesTable) =>
  fromResponse(
    await unwrapData(
      replaceSalesBoardTable({
        properties,
        view: toWire<AdminSalesBoardTableRequestView>(view),
      }),
    ),
  );

/** 행 하나의 사용자 정의 값 합치기를 캐시 없이 보낸다. 여러 행을 차례로 바꾸는 쪽(리드 표 일괄 바꾸기, AI 비서)도 쓴다. */
export const patchCustomFields = (salesLeadId: number, values: CustomFields) =>
  unwrapData(
    updateSalesLeadCustomFields(salesLeadId, {
      values: toWire<AdminSalesLeadCustomFieldsRequestValues>(values),
    }),
  );

export function useSalesTable() {
  return useQuery({ queryKey: TABLE_KEY, queryFn: getTable });
}

/** 표 문서를 고치는 일들. 목록 표·상세·딜 표가 같은 모양으로 쓴다. */
export interface TableDocumentEditor {
  table: SalesTable;
  saveView: (view: SalesTableView) => void;
  addProperty: (name: string, type: PropertyType) => SalesTableProperty;
  changeProperty: (property: SalesTableProperty) => void;
  deleteProperty: (id: string) => void;
  createOption: (propertyId: string, name: string) => PropertyOption;
  /** 표 문서를 통째로 저장하고 끝날 때까지 기다린다. 여러 속성·선택지를 한 번에 더한 뒤 그 값을 쓰는 요청을 이어 보낼 때 쓴다. */
  saveTable: (next: SalesTable) => Promise<SalesTable>;
}

/**
 * 표 문서 하나를 고치는 일들. 컬럼을 더하고 고치고 지운다. 컬럼을 지우면 뷰의 순서·숨김·정렬·필터·폭에서도 그 컬럼을
 * 뺀다. 행에 남은 값은 지우지 않는다(정의에 없는 키는 읽지 않는다). 세일즈 보드 목록 표와 딜 표(`entities/sales-deal`)가
 * 같은 규칙이라 쿼리 키와 저장 함수만 받는다.
 *
 * 저장은 통째로 한다. 컬럼 추가·필터 변경이 바로 보여야 해서 낙관적으로 바꾸고, 실패하면 되돌린다. 저장은 마지막 상태
 * 전체를 보내므로 연달아 바꿔도 마지막 요청이 이긴다.
 */
export function useTableDocumentEditor(
  {
    queryKey,
    table,
    put,
  }: {
    queryKey: QueryKey;
    table: SalesTable;
    put: (table: SalesTable) => Promise<SalesTable>;
  },
  onError: (error: unknown) => void,
): TableDocumentEditor {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: put,
    onMutate: async (next: SalesTable) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<SalesTable>(queryKey);
      queryClient.setQueryData(queryKey, next);
      return { previous };
    },
    onError: (_error, _table, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
  });
  // 연달아 고칠 때 앞의 낙관적 저장을 덮지 않게 늘 캐시의 최신 문서에서 시작한다.
  const latest = () => queryClient.getQueryData<SalesTable>(queryKey) ?? table;
  const commit = (next: SalesTable) => save.mutate(next, { onError });

  // 칸반 설정(커스텀 칸반 `view.kanbans`, 기본 칸반 `view.defaultKanban`)과 캘린더 표시 설정(`view.calendar`), 리드 표의 탭별
  // 숨김(`view.byKind`)은 표 뷰와 같은 문서에 산다. 표 뷰만 바꾸는 저장(보기 초기화 포함)이 이 설정을 지우지 않게, 보내지 않으면
  // 지금 것을 그대로 둔다.
  const saveView = (view: SalesTableView) => {
    const current = latest();
    const kanbans = view.kanbans ?? current.view.kanbans;
    const defaultKanban = view.defaultKanban ?? current.view.defaultKanban;
    const calendar = view.calendar ?? current.view.calendar;
    const byKind = view.byKind ?? current.view.byKind;
    commit({
      ...current,
      view: {
        ...view,
        ...(kanbans ? { kanbans } : {}),
        ...(defaultKanban ? { defaultKanban } : {}),
        ...(calendar ? { calendar } : {}),
        ...(byKind ? { byKind } : {}),
      },
    });
  };
  const addProperty = (name: string, type: PropertyType) => {
    const current = latest();
    const property: SalesTableProperty = {
      id: newId('c'),
      name,
      type,
      options: [],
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
        ...(view.kanbans ? { kanbans: view.kanbans } : {}),
        ...(view.defaultKanban ? { defaultKanban: view.defaultKanban } : {}),
        ...(view.calendar ? { calendar: view.calendar } : {}),
        ...(view.byKind
          ? {
              byKind: Object.fromEntries(
                Object.entries(view.byKind).map(([kind, hiding]) => [
                  kind,
                  {
                    hidden: hiding.hidden.filter((key) => key !== id),
                    ...(hiding.shown ? { shown: hiding.shown.filter((key) => key !== id) } : {}),
                  },
                ]),
              ),
            }
          : {}),
      },
    });
  };
  const createOption = (propertyId: string, name: string): PropertyOption => {
    const option = { id: newId('o'), name };
    const property = latest().properties.find((item) => item.id === propertyId);
    if (property) changeProperty({ ...property, options: [...property.options, option] });
    return option;
  };

  const saveTable = (next: SalesTable) => save.mutateAsync(next);

  return { table, saveView, addProperty, changeProperty, deleteProperty, createOption, saveTable };
}

/** 세일즈 보드 목록 표의 표 문서를 고치는 일들. 목록 표와 상세가 함께 쓴다. */
export function useSalesTableEditor(onError: (error: unknown) => void) {
  const { data: table = EMPTY_TABLE } = useSalesTable();
  return useTableDocumentEditor({ queryKey: TABLE_KEY, table, put: putTable }, onError);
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
      const snapshot = queryClient.getQueriesData<AdminSalesBoardResponse>({
        queryKey: BOARD_CARDS_KEY,
      });
      queryClient.setQueriesData<AdminSalesBoardResponse>({ queryKey: BOARD_CARDS_KEY }, (board) =>
        board
          ? {
              ...board,
              cards: board.cards.map((card) =>
                card.id === salesLeadId
                  ? {
                      ...card,
                      customFields: toWire<AdminSalesBoardCardResponse['customFields']>(
                        merge(card.customFields, values),
                      ),
                    }
                  : card,
              ),
            }
          : board,
      );
      const detail = queryClient.getQueryData(detailKey(salesLeadId));
      queryClient.setQueryData<AdminSalesLeadDetailResponse | undefined>(
        detailKey(salesLeadId),
        (current) =>
          current
            ? {
                ...current,
                customFields: toWire<AdminSalesLeadDetailResponse['customFields']>(
                  merge(current.customFields, values),
                ),
              }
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

/** 보낸 키만 합치고 `null` 은 지운다(서버와 같다). */
function merge(current: CustomFields, values: CustomFields): CustomFields {
  const next = { ...current };
  for (const [key, value] of Object.entries(values)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}
