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
  type CreateSalesDealRequest,
  EMPTY_DEAL_OPTIONS,
  type ImportSalesDealRow,
  type ImportSalesDealsResult,
  type SalesDeal,
  type SalesDealFields,
  type SalesDealOptions,
} from '../model/types';

/**
 * 딜 목록·만들기·고치기·지우기, 단계 선택지, 딜 표 문서. 백엔드가 아직 없어 생성 함수가 없다. 목 핸들러
 * (`mocks/admin/salesDeals.ts`)가 계약이고, 생성 함수와 같은 `httpClient` 로 불러 인증·오류 처리는 같다. 백엔드가 생기면 생성
 * 함수로 바꾼다.
 *
 * 목록은 한 번에 전부 받고(거르기는 화면이 한다) 칸을 고치면 목록 캐시를 바로 바꾼다. 세일즈 보드(칸반·목록·캘린더), 매출 탭,
 * 리드 상세의 딜 칸, 리드 표의 매출 칸이 같은 목록 캐시를 본다.
 *
 * 딜을 만들고 고치고 지우면 서버가 그 리드 타임라인에 딜 변경 메모를 남긴다. 그래서 바꾼 뒤에는 리드·고객사 키
 * (`['admin', 'sales-leads']`, 리드 상세·보드 카드)도 다시 읽는다. 표 문서와 단계 선택지는 메모를 남기지 않는다.
 */

const BASE = '/api/v1/admin/sales-deals';
const ALL_KEY = ['admin', 'sales-deals'] as const;
const LIST_KEY = [...ALL_KEY, 'list'] as const;
const TABLE_KEY = [...ALL_KEY, 'table'] as const;
const OPTIONS_KEY = [...ALL_KEY, 'options'] as const;
/** 딜 변경 메모가 붙는 리드 상세·보드 카드의 키(`entities/sales-lead`, `entities/sales-board`). */
const SALES_LEADS_KEY = ['admin', 'sales-leads'] as const;

/** 여러 건 삭제 한 번에 보낼 수 있는 딜 수(목 한도, 리드와 같다). */
export const MAX_SALES_DEALS_PER_DELETE = 500;

/** 가져오기 한 번에 보낼 수 있는 행 수(목 한도). */
export const MAX_SALES_DEALS_PER_IMPORT = 2000;

type Envelope<T> = { data: T };

const send = async <T>(path: string, method: string, body?: unknown) =>
  (
    await httpClient<Envelope<T>>(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  ).data;

/** 서버 표 문서를 화면 모양으로. 서버는 뷰 모양을 보지 않아 `parseView` 로 다시 읽는다. */
const toTable = (table: { properties: SalesTableProperty[]; view: unknown } | null): SalesTable =>
  table ? { properties: table.properties, view: parseView(table.view) } : EMPTY_TABLE;

const getTable = async () =>
  toTable(await send<{ properties: SalesTableProperty[]; view: unknown }>(`${BASE}/table`, 'GET'));

const putTable = async (table: SalesTable) =>
  toTable(
    await send<{ properties: SalesTableProperty[]; view: unknown }>(`${BASE}/table`, 'PUT', table),
  );

export function useSalesDeals() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async () => (await send<{ deals: SalesDeal[] }>(BASE, 'GET')).deals,
  });
}

/** 목록 캐시의 한 딜을 바꾼다. */
function useReplaceInList() {
  const queryClient = useQueryClient();
  return (id: number, change: (deal: SalesDeal) => SalesDeal) =>
    queryClient.setQueryData<SalesDeal[]>(LIST_KEY, (deals) =>
      deals?.map((deal) => (deal.id === id ? change(deal) : deal)),
    );
}

/** 낙관적으로 칸을 바꾼 딜. 결제는 보낸 칸만 합친다. 서버가 채우는 칸(담당자 이름, 리드 요약)은 성공 뒤 바뀐다. */
const applyFields = (deal: SalesDeal, fields: SalesDealFields): SalesDeal => {
  const { payment, managerUserId: _managerUserId, salesLeadId: _salesLeadId, ...rest } = fields;
  return { ...deal, ...rest, payment: { ...deal.payment, ...payment } };
};

/** 만들기. 만든 딜을 목록 끝에 바로 붙이고 목록을 다시 읽는다. */
export function useCreateSalesDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSalesDealRequest) => send<SalesDeal>(BASE, 'POST', body),
    onSuccess: (created) => {
      queryClient.setQueryData<SalesDeal[]>(LIST_KEY, (deals) =>
        deals ? [...deals, created] : deals,
      );
      void queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY });
      return queryClient.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
}

/**
 * 고정 칸 고치기. 보낸 칸만 바뀐다. 칸이 바로 바뀌어 보이도록 목록을 낙관적으로 고치고, 실패하면 되돌린다. 성공하면 서버가 준
 * 딜로 바꾼다.
 */
export function useUpdateSalesDeal() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: ({ id, fields }: { id: number; fields: SalesDealFields }) =>
      send<SalesDeal>(`${BASE}/${id}`, 'PATCH', fields),
    onMutate: async ({ id, fields }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<SalesDeal[]>(LIST_KEY);
      replace(id, (deal) => applyFields(deal, fields));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(LIST_KEY, context.previous);
    },
    onSuccess: (updated) => {
      replace(updated.id, () => updated);
      return queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY });
    },
  });
}

/** 사용자 정의 값 합치기. 키는 딜 표 문서의 속성 id 이고 `null` 은 지운다. 낙관적으로 고치고 실패하면 되돌린다. */
export function useUpdateSalesDealCustomFields() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: ({ id, values }: { id: number; values: CustomFields }) =>
      send<{ salesDealId: number; customFields: CustomFields }>(
        `${BASE}/${id}/custom-fields`,
        'PATCH',
        { values },
      ),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<SalesDeal[]>(LIST_KEY);
      replace(id, (deal) => {
        const customFields = { ...deal.customFields };
        for (const [key, value] of Object.entries(values)) {
          if (value === null) delete customFields[key];
          else customFields[key] = value;
        }
        return { ...deal, customFields };
      });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(LIST_KEY, context.previous);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
  });
}

export function useDeleteSalesDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => send<null>(`${BASE}/${id}`, 'DELETE'),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
      ]),
  });
}

/** 여러 건 삭제(500건까지). 없거나 이미 지운 id 는 서버가 건너뛰고 수를 돌려준다. */
export function useDeleteSalesDeals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (salesDealIds: number[]) =>
      send<{ deletedCount: number; skippedCount: number }>(`${BASE}/deletions`, 'POST', {
        salesDealIds,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
      ]),
  });
}

/**
 * CSV 가져오기. 딜을 한 번에 만든다. 한 행이라도 틀리면 아무것도 만들지 않고 400 의 message 에 어긴 칸을 한 줄씩 준다. 옛 딜
 * id 가 이미 있는 행은 건너뛴다.
 */
export function useImportSalesDeals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: ImportSalesDealRow[]) =>
      send<ImportSalesDealsResult>(`${BASE}/imports`, 'POST', { rows }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

export function useSalesDealTable() {
  return useQuery({ queryKey: TABLE_KEY, queryFn: getTable });
}

/** 딜 표 문서를 고치는 일들. 리드 표와 같은 규칙이다(`useTableDocumentEditor`). */
export function useSalesDealTableEditor(onError: (error: unknown) => void) {
  const { data: table = EMPTY_TABLE } = useSalesDealTable();
  return useTableDocumentEditor({ queryKey: TABLE_KEY, table, put: putTable }, onError);
}

/** 단계 선택지. 매출 탭·리드 상세·새 딜 폼·목록 표 매출 칸이 함께 본다. */
export function useSalesDealOptions() {
  const query = useQuery({
    queryKey: OPTIONS_KEY,
    queryFn: () => send<SalesDealOptions>(`${BASE}/options`, 'GET'),
  });
  return { ...query, options: query.data ?? EMPTY_DEAL_OPTIONS };
}

/**
 * 단계 선택지 목록 전체를 바꾼다. 바로 바뀌어 보이도록 낙관적으로 고치고, 실패하면(쓰는 딜이 있는 단계를 지울 때 등) 되돌린다.
 * 딜에는 단계 id 가 있어 이름을 바꿔도 목록을 다시 읽을 필요가 없다.
 */
export function useSaveSalesDealOptions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (options: SalesDealOptions) =>
      send<SalesDealOptions>(`${BASE}/options`, 'PUT', options),
    onMutate: async (options) => {
      await queryClient.cancelQueries({ queryKey: OPTIONS_KEY });
      const previous = queryClient.getQueryData<SalesDealOptions>(OPTIONS_KEY);
      queryClient.setQueryData(OPTIONS_KEY, options);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(OPTIONS_KEY, context.previous);
    },
    onSuccess: (saved) => queryClient.setQueryData(OPTIONS_KEY, saved),
  });
}
