import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '@ogonggo/api/src/lib/http-client';
import { useTableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import {
  type CustomFields,
  EMPTY_TABLE,
  type SalesTable,
  type SalesTableProperty,
  parseView,
} from '@/entities/sales-table/model/types';
import {
  type CreateSalesRevenueRequest,
  EMPTY_REVENUE_OPTIONS,
  type ImportSalesRevenueRow,
  type ImportSalesRevenuesResult,
  type SalesRevenue,
  type SalesRevenueFields,
  type SalesRevenueOptions,
} from '../model/types';

/**
 * 매출 기록 목록·만들기·고치기·지우기와 매출 표 문서. 백엔드가 아직 없어 생성 함수가 없다. 목 핸들러
 * (`mocks/admin/salesRevenues.ts`)가 계약이고, 생성 함수와 같은 `httpClient` 로 불러 인증·오류 처리는 같다. 백엔드가 생기면
 * 생성 함수로 바꾼다.
 *
 * 목록은 한 번에 전부 받고(거르기는 화면이 한다) 칸을 고치면 목록 캐시를 바로 바꾼다. 매출 페이지와 리드 상세의 매출 칸이 같은
 * 목록 캐시를 본다.
 */

const BASE = '/api/v1/admin/sales-revenues';
const ALL_KEY = ['admin', 'sales-revenues'] as const;
const LIST_KEY = [...ALL_KEY, 'list'] as const;
const TABLE_KEY = [...ALL_KEY, 'table'] as const;
const OPTIONS_KEY = [...ALL_KEY, 'options'] as const;

/** 여러 건 삭제 한 번에 보낼 수 있는 행 수(목 한도, 리드와 같다). */
export const MAX_SALES_REVENUES_PER_DELETE = 500;

/** 가져오기 한 번에 보낼 수 있는 행 수(목 한도). */
export const MAX_SALES_REVENUES_PER_IMPORT = 2000;

type Envelope<T> = { data: T };

const send = async <T>(path: string, method: string, body?: unknown) =>
  (
    await httpClient<Envelope<T>>(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  ).data;

const getRevenues = async () =>
  (await httpClient<Envelope<{ revenues: SalesRevenue[] }>>(BASE)).data.revenues;

/** 서버 표 문서를 화면 모양으로. 서버는 뷰 모양을 보지 않아 `parseView` 로 다시 읽는다. */
const toTable = (table: { properties: SalesTableProperty[]; view: unknown } | null): SalesTable =>
  table ? { properties: table.properties, view: parseView(table.view) } : EMPTY_TABLE;

const getTable = async () =>
  toTable(await send<{ properties: SalesTableProperty[]; view: unknown }>(`${BASE}/table`, 'GET'));

const putTable = async (table: SalesTable) =>
  toTable(
    await send<{ properties: SalesTableProperty[]; view: unknown }>(`${BASE}/table`, 'PUT', table),
  );

export function useSalesRevenues() {
  return useQuery({ queryKey: LIST_KEY, queryFn: getRevenues });
}

/** 목록 캐시의 한 행을 바꾼다. */
function useReplaceInList() {
  const queryClient = useQueryClient();
  return (id: number, change: (row: SalesRevenue) => SalesRevenue) =>
    queryClient.setQueryData<SalesRevenue[]>(LIST_KEY, (rows) =>
      rows?.map((row) => (row.id === id ? change(row) : row)),
    );
}

/** 만들기. 만든 행을 목록 끝에 바로 붙이고, 회사·계약 칸이 서버 값이 되도록 목록을 다시 읽는다. */
export function useCreateSalesRevenue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSalesRevenueRequest) => send<SalesRevenue>(BASE, 'POST', body),
    onSuccess: (created) => {
      queryClient.setQueryData<SalesRevenue[]>(LIST_KEY, (rows) =>
        rows ? [...rows, created] : rows,
      );
      return queryClient.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
}

/**
 * 고정 칸 고치기. 보낸 칸만 바뀐다. 칸이 바로 바뀌어 보이도록 목록을 낙관적으로 고치고, 실패하면 되돌린다. 성공하면 서버가 준
 * 행(광고상품 금액, 연결 행 이름 등 서버가 채우는 칸 포함)으로 바꾼다.
 */
export function useUpdateSalesRevenue() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: ({ id, fields }: { id: number; fields: SalesRevenueFields }) =>
      send<SalesRevenue>(`${BASE}/${id}`, 'PATCH', fields),
    onMutate: async ({ id, fields }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<SalesRevenue[]>(LIST_KEY);
      replace(id, (row) => ({ ...row, ...fields }));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(LIST_KEY, context.previous);
    },
    onSuccess: (updated) => replace(updated.id, () => updated),
  });
}

/** 사용자 정의 값 합치기. 키는 매출 표 문서의 속성 id 이고 `null` 은 지운다. 낙관적으로 고치고 실패하면 되돌린다. */
export function useUpdateSalesRevenueCustomFields() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: ({ id, values }: { id: number; values: CustomFields }) =>
      send<{ salesRevenueId: number; customFields: CustomFields }>(
        `${BASE}/${id}/custom-fields`,
        'PATCH',
        { values },
      ),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<SalesRevenue[]>(LIST_KEY);
      replace(id, (row) => {
        const customFields = { ...row.customFields };
        for (const [key, value] of Object.entries(values)) {
          if (value === null) delete customFields[key];
          else customFields[key] = value;
        }
        return { ...row, customFields };
      });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(LIST_KEY, context.previous);
    },
  });
}

export function useDeleteSalesRevenue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => send<null>(`${BASE}/${id}`, 'DELETE'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/** 여러 건 삭제(500건까지). 없거나 이미 지운 id 는 서버가 건너뛰고 수를 돌려준다. */
export function useDeleteSalesRevenues() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (salesRevenueIds: number[]) =>
      send<{ deletedCount: number; skippedCount: number }>(`${BASE}/deletions`, 'POST', {
        salesRevenueIds,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/**
 * CSV 가져오기. 행을 한 번에 만든다. 한 행이라도 틀리면 아무것도 만들지 않고 400 의 message 에 어긴 칸을 한 줄씩 준다.
 * 옛 딜 id 가 이미 있는 행은 건너뛴다.
 */
export function useImportSalesRevenues() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: ImportSalesRevenueRow[]) =>
      send<ImportSalesRevenuesResult>(`${BASE}/imports`, 'POST', { rows }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

export function useSalesRevenueTable() {
  return useQuery({ queryKey: TABLE_KEY, queryFn: getTable });
}

/** 매출 표 문서를 고치는 일들. 리드 표와 같은 규칙이다(`useTableDocumentEditor`). */
export function useSalesRevenueTableEditor(onError: (error: unknown) => void) {
  const { data: table = EMPTY_TABLE } = useSalesRevenueTable();
  return useTableDocumentEditor({ queryKey: TABLE_KEY, table, put: putTable }, onError);
}

/** 종류·상태 선택지. 매출 페이지·리드 상세·새 매출 폼이 함께 본다. */
export function useSalesRevenueOptions() {
  const query = useQuery({
    queryKey: OPTIONS_KEY,
    queryFn: () => send<SalesRevenueOptions>(`${BASE}/options`, 'GET'),
  });
  return { ...query, options: query.data ?? EMPTY_REVENUE_OPTIONS };
}

/**
 * 종류·상태 선택지 목록 전체를 바꾼다. 바로 바뀌어 보이도록 낙관적으로 고치고, 실패하면(쓰는 행이 있는 선택지를 지울 때 등)
 * 되돌린다. 행에는 선택지 id 가 있어 이름을 바꿔도 목록을 다시 읽을 필요가 없다.
 */
export function useSaveSalesRevenueOptions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (options: SalesRevenueOptions) =>
      send<SalesRevenueOptions>(`${BASE}/options`, 'PUT', options),
    onMutate: async (options) => {
      await queryClient.cancelQueries({ queryKey: OPTIONS_KEY });
      const previous = queryClient.getQueryData<SalesRevenueOptions>(OPTIONS_KEY);
      queryClient.setQueryData(OPTIONS_KEY, options);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(OPTIONS_KEY, context.previous);
    },
    onSuccess: (saved) => queryClient.setQueryData(OPTIONS_KEY, saved),
  });
}
