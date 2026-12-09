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
import type {
  CreateManualContractRequest,
  ImportManualContractRow,
  ImportManualContractsResult,
  ManualContractFields,
  RevenueContract,
} from '../model/revenueContract';

/**
 * 계약 기준 매출의 읽기·쓰기(광고 계약의 직접 추가, 리드 연결, 사용자 속성, 매출 표 문서). 백엔드가 아직 없어 생성 함수가
 * 없다. 목 핸들러(`mocks/admin/advertisementContractRevenue.ts`)가 계약이고, 생성 함수와 같은 `httpClient` 로 불러 인증·오류
 * 처리는 같다. 코드젠 뒤 생성 함수로 바꾼다.
 *
 * 쿼리 키는 광고 계약 키(`['admin', 'advertisement-contracts']`) 아래에 둔다. 계약 상세에서 상태·결제 금액을 바꾸면(그 키 전체를
 * 무효화) 매출 목록도 다시 읽고, 여기서 쓰면 계약 목록·상세도 다시 읽는다. 매출 화면·리드 상세·세일즈 목록 표가 같은 목록
 * 캐시를 본다.
 */

const BASE = '/api/v1/admin/advertisement-contracts';
const ALL_KEY = ['admin', 'advertisement-contracts'] as const;
const LIST_KEY = [...ALL_KEY, 'revenue'] as const;
const TABLE_KEY = [...ALL_KEY, 'revenue-table'] as const;

/** 여러 행 지우기 한 번에 고를 수 있는 수(화면 한도). 서버는 한 건씩 받는다. */
export const MAX_MANUAL_CONTRACTS_PER_DELETE = 500;

/** 가져오기 한 번에 보낼 수 있는 행 수(목 한도). */
export const MAX_MANUAL_CONTRACTS_PER_IMPORT = 2000;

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

/** 광고 신청·직접 추가 계약 전부(모든 상태). 거르기·집계는 화면이 한다. */
export function useRevenueContracts() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async () =>
      (await send<{ contracts: RevenueContract[] }>(`${BASE}/revenue`, 'GET')).contracts,
  });
}

/** 목록 캐시의 한 행을 바꾼다. */
function useReplaceInList() {
  const queryClient = useQueryClient();
  return (id: number, change: (row: RevenueContract) => RevenueContract) =>
    queryClient.setQueryData<RevenueContract[]>(LIST_KEY, (rows) =>
      rows?.map((row) => (row.id === id ? change(row) : row)),
    );
}

/** 계약 목록·상세와 매출 목록을 다시 읽는다. 매출 표 문서는 바뀌지 않아 뺀다. */
function useInvalidateContracts() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: ALL_KEY,
      predicate: (query) => query.queryKey[2] !== TABLE_KEY[2],
    });
}

/** 직접 추가. 만든 줄을 돌려준다. */
export function useCreateManualContract() {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: (body: CreateManualContractRequest) =>
      send<RevenueContract>(`${BASE}/manual`, 'POST', body),
    onSuccess: invalidate,
  });
}

/**
 * 직접 추가 계약의 고정 칸 고치기. 칸이 바로 바뀌어 보이도록 목록을 낙관적으로 고치고 실패하면 되돌린다. 성공하면 서버가 준
 * 줄로 바꾸고 계약 상세·목록을 다시 읽는다.
 */
export function useUpdateManualContract() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: ({ id, fields }: { id: number; fields: ManualContractFields }) =>
      send<RevenueContract>(`${BASE}/${id}/manual`, 'PATCH', fields),
    onMutate: async ({ id, fields }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<RevenueContract[]>(LIST_KEY);
      replace(id, (row) => ({ ...row, ...fields }));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(LIST_KEY, context.previous);
    },
    onSuccess: (updated) => {
      replace(updated.id, () => updated);
      return invalidate();
    },
  });
}

/** 리드·고객사 연결 바꾸기(모든 계약). `null` 은 연결을 지운다(광고 신청 계약은 회원 연결 행으로 돌아간다). */
export function useChangeContractSalesLead() {
  const replace = useReplaceInList();
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: ({ id, salesLeadId }: { id: number; salesLeadId: number | null }) =>
      send<RevenueContract>(`${BASE}/${id}/sales-lead`, 'PATCH', { salesLeadId }),
    onSuccess: (updated) => {
      replace(updated.id, () => updated);
      return invalidate();
    },
  });
}

/** 사용자 정의 값 합치기. 키는 매출 표 문서의 속성 id 이고 `null` 은 지운다. 낙관적으로 고치고 실패하면 되돌린다. */
export function useUpdateContractCustomFields() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: ({ id, values }: { id: number; values: CustomFields }) =>
      send<{ contractId: number; customFields: CustomFields }>(
        `${BASE}/${id}/custom-fields`,
        'PATCH',
        { values },
      ),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: LIST_KEY });
      const previous = queryClient.getQueryData<RevenueContract[]>(LIST_KEY);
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

/** 직접 추가 계약 하나 지우기. 다른 경로의 계약은 서버가 409 로 거절한다. */
export function useDeleteManualContract() {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: (id: number) => send<null>(`${BASE}/${id}`, 'DELETE'),
    onSuccess: invalidate,
  });
}

/** 여러 직접 추가 계약 지우기. 서버에 여러 건 경로가 없어 한 건씩 차례로 지운다. 중간에 실패하면 거기서 멈춘다. */
export function useDeleteManualContracts() {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: async (ids: number[]) => {
      for (const id of ids) await send<null>(`${BASE}/${id}`, 'DELETE');
    },
    onSettled: invalidate,
  });
}

/**
 * CSV 가져오기. 직접 추가 계약을 한 번에 만든다. 한 행이라도 틀리면 아무것도 만들지 않고 400 의 message 에 어긴 칸을 한 줄씩
 * 준다. 옛 딜 id 가 이미 있는 행은 건너뛴다.
 */
export function useImportManualContracts() {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: (rows: ImportManualContractRow[]) =>
      send<ImportManualContractsResult>(`${BASE}/manual/imports`, 'POST', { rows }),
    onSuccess: invalidate,
  });
}

export function useRevenueContractTable() {
  return useQuery({ queryKey: TABLE_KEY, queryFn: getTable });
}

/** 매출 표 문서를 고치는 일들. 리드 표와 같은 규칙이다(`useTableDocumentEditor`). */
export function useRevenueContractTableEditor(onError: (error: unknown) => void) {
  const { data: table = EMPTY_TABLE } = useRevenueContractTable();
  return useTableDocumentEditor({ queryKey: TABLE_KEY, table, put: putTable }, onError);
}
