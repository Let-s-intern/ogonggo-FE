import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '@ogonggo/api';
import {
  type AdminSalesBoardTableRequestView,
  type AdminSalesBoardTableResponse,
  type AdminSalesDealCustomFieldsRequestValues,
  type AdminSalesDealImportRequest,
  type CreateAdminSalesDealRequest,
  type UpdateAdminSalesDealRequest,
  createSalesDeal,
  deleteSalesDeal,
  deleteSalesDealAdvertisementContract,
  deleteSalesDeals,
  getSalesDealOptions,
  getSalesDealTable,
  importSalesDeals,
  listSalesDeals,
  replaceSalesDealAdvertisementContract,
  replaceSalesDealOptions,
  replaceSalesDealTable,
  updateSalesDeal,
  updateSalesDealCustomFields,
} from '@ogonggo/api/src/admin';
import { useTableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import {
  type CustomFields,
  EMPTY_TABLE,
  type SalesTable,
  parseView,
} from '@/entities/sales-table/model/types';
import { errorCode } from '@/shared/api/advertisementErrors';
import { unwrapData } from '@/shared/api/unwrapData';
import {
  type CreateSalesDealRequest,
  EMPTY_DEAL_OPTIONS,
  type ImportSalesDealRow,
  type SalesDeal,
  type SalesDealFields,
  type SalesDealOptions,
} from '../model/types';

/**
 * 딜 목록·만들기·고치기·지우기, 단계 선택지, 딜 표 문서(`/api/v1/admin/sales-deals`, 백엔드 LC-3721). 생성 함수를 부른다.
 *
 * 목록은 한 번에 전부 받고(거르기는 화면이 한다) 칸을 고치면 목록 캐시를 바로 바꾼다. 세일즈 보드(칸반·목록·캘린더), 매출 탭,
 * 리드 상세의 딜 칸, 리드 표의 매출 칸이 같은 목록 캐시를 본다.
 *
 * 딜을 만들고 고치고 지우면 서버가 그 리드 타임라인에 딜 변경 메모를 남긴다. 그래서 바꾼 뒤에는 리드·고객사 키
 * (`['admin', 'sales-leads']`, 리드 상세·보드 카드)도 다시 읽는다. 표 문서와 단계 선택지는 메모를 남기지 않는다.
 *
 * 생성 타입은 선택 칸에 `null` 을 적지 못하고 사용자 속성·뷰 값을 객체로만 적는다. 서버가 실제로 주고받는 모양(`../model/types`)
 * 과 생성 타입 사이를 맞추는 일을 `fromWire`·`toWire` 두 곳에 둔다.
 */

const ALL_KEY = ['admin', 'sales-deals'] as const;
const LIST_KEY = [...ALL_KEY, 'list'] as const;
const TABLE_KEY = [...ALL_KEY, 'table'] as const;
const OPTIONS_KEY = [...ALL_KEY, 'options'] as const;
/** 딜 변경 메모가 붙는 리드 상세·보드 카드의 키(`entities/sales-lead`, `entities/sales-board`). */
const SALES_LEADS_KEY = ['admin', 'sales-leads'] as const;

/** 여러 건 삭제 한 번에 보낼 수 있는 딜 수(서버 한도, 리드와 같다). */
export const MAX_SALES_DEALS_PER_DELETE = 500;

/** 가져오기 한 번에 보낼 수 있는 행 수(서버 한도). */
export const MAX_SALES_DEALS_PER_IMPORT = 2000;

/** 서버 응답을 화면 타입으로. 없는 값은 서버가 `null` 로 준다. */
const fromWire = <T>(value: unknown) => value as T;

/** 화면 값(`null` 비우기, 사용자 속성·뷰 값)을 생성 요청 타입으로. */
const toWire = <T>(value: unknown) => value as T;

/** 서버 표 문서를 화면 모양으로. 서버는 뷰 모양을 보지 않아 `parseView` 로 다시 읽는다. */
const toTable = (table: AdminSalesBoardTableResponse | undefined): SalesTable =>
  table ? { properties: table.properties, view: parseView(table.view) } : EMPTY_TABLE;

const getTable = async () => toTable(await unwrapData(getSalesDealTable()));

const putTable = async ({ properties, view }: SalesTable) =>
  toTable(
    await unwrapData(
      replaceSalesDealTable({ properties, view: toWire<AdminSalesBoardTableRequestView>(view) }),
    ),
  );

/**
 * 쓰는 딜이 있는 단계를 빼서 서버가 거절했을 때(`SALES_DEAL_STAGE_IN_USE`). 서버 문구는 어느 단계인지 적지 않아 딜 목록으로
 * 세어 `'<이름>'을(를) 쓰는 딜이 N건` 으로 바꾼다. 목록을 아직 못 읽었거나 셀 딜이 없으면 서버 문구 그대로다.
 */
function stageInUseError(
  error: unknown,
  previous: SalesDealOptions | undefined,
  next: SalesDealOptions,
  deals: SalesDeal[] | undefined,
): unknown {
  if (!(error instanceof HttpError) || errorCode(error) !== 'SALES_DEAL_STAGE_IN_USE') return error;
  const kept = new Set(next.stages.map((stage) => stage.id));
  const removed = (previous?.stages ?? []).filter((stage) => !kept.has(stage.id));
  const used = removed
    .map((stage) => ({
      name: stage.name,
      count: (deals ?? []).filter((deal) => deal.stageId === stage.id).length,
    }))
    .filter((stage) => stage.count > 0);
  if (used.length === 0) return error;
  const message = `${used
    .map((stage) => `'${stage.name}'을(를) 쓰는 딜이 ${stage.count}건`)
    .join(', ')} 있어 지울 수 없습니다. 그 딜의 단계를 먼저 바꿔 주세요.`;
  return new HttpError(
    error.message,
    error.status,
    JSON.stringify({ status: error.status, code: 'SALES_DEAL_STAGE_IN_USE', message }),
  );
}

export function useSalesDeals() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async () => fromWire<SalesDeal[]>((await unwrapData(listSalesDeals()))?.deals ?? []),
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
    mutationFn: async (body: CreateSalesDealRequest) =>
      fromWire<SalesDeal>(
        await unwrapData(createSalesDeal(toWire<CreateAdminSalesDealRequest>(body))),
      ),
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
    mutationFn: async ({ id, fields }: { id: number; fields: SalesDealFields }) =>
      fromWire<SalesDeal>(
        await unwrapData(updateSalesDeal(id, toWire<UpdateAdminSalesDealRequest>(fields))),
      ),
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
      unwrapData(
        updateSalesDealCustomFields(id, {
          values: toWire<AdminSalesDealCustomFieldsRequestValues>(values),
        }),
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

/**
 * 딜에 기존 광고 계약 연결(LC-3730). 딜 하나에 계약 하나이고 계약 하나는 지우지 않은 딜 하나에만 붙는다. 다른 딜에 붙은 계약은
 * 409 `ADVERTISEMENT_CONTRACT_LINKED_TO_OTHER_DEAL`, 이미 다른 계약이 붙은 딜은 409 `SALES_DEAL_ADVERTISEMENT_CONTRACT_ALREADY_LINKED`
 * (해제한 뒤 연결한다)다. 서버가 준 딜로 목록을 바꾸고, 변경 메모가 붙는 리드 키를 다시 읽는다.
 */
export function useLinkSalesDealContract() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: async ({
      id,
      advertisementContractId,
    }: {
      id: number;
      advertisementContractId: number;
    }) =>
      fromWire<SalesDeal>(
        await unwrapData(replaceSalesDealAdvertisementContract(id, { advertisementContractId })),
      ),
    onSuccess: (updated) => {
      replace(updated.id, () => updated);
      return queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY });
    },
  });
}

/** 딜의 광고 계약 연결 해제. 계약은 그대로 남아 다른 딜에 붙일 수 있다. 연결이 없어도 성공한다. */
export function useUnlinkSalesDealContract() {
  const queryClient = useQueryClient();
  const replace = useReplaceInList();
  return useMutation({
    mutationFn: (id: number) => unwrapData(deleteSalesDealAdvertisementContract(id)),
    onSuccess: (_data, id) => {
      replace(id, (deal) => ({ ...deal, advertisementContract: null }));
      return queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY });
    },
  });
}

export function useDeleteSalesDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteSalesDeal(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
      ]),
  });
}

/** 여러 건 삭제(500건까지). 없거나 이미 지운 id 는 서버가 건너뛰고 수를 돌려준다. id 는 양수여야 한다. */
export function useDeleteSalesDeals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (salesDealIds: number[]) => unwrapData(deleteSalesDeals({ salesDealIds })),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
      ]),
  });
}

/**
 * CSV 가져오기. 딜을 한 번에 만든다. 한 행이라도 틀리면 아무것도 만들지 않고 400 의 message 에 어긴 칸을 준다. 필수·길이·형식
 * 문제는 그것만 칸 이름 순으로 `, ` 로 이어 먼저 주고, 단계·담당자·기간·리드·사용자 속성 문제는 행 순서대로 한 줄씩 준다. 옛
 * 딜 id 가 이미 있는 행은 건너뛴다.
 */
export function useImportSalesDeals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: ImportSalesDealRow[]) =>
      unwrapData(importSalesDeals({ rows: toWire<AdminSalesDealImportRequest['rows']>(rows) })),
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
    queryFn: async () => (await unwrapData(getSalesDealOptions())) ?? EMPTY_DEAL_OPTIONS,
  });
  return { ...query, options: query.data ?? EMPTY_DEAL_OPTIONS };
}

/**
 * 단계 선택지 목록 전체를 바꾼다. 바로 바뀌어 보이도록 낙관적으로 고치고, 실패하면(쓰는 딜이 있는 단계를 지울 때 등) 되돌린다.
 * 딜에는 단계 id 가 있어 이름을 바꿔도 목록을 다시 읽을 필요가 없다. 쓰는 딜이 있는 단계를 지우려 하면 어느 단계를 몇 건이
 * 쓰는지 오류 문구에 적는다(`stageInUseError`).
 */
export function useSaveSalesDealOptions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (options: SalesDealOptions) => {
      const previous = queryClient.getQueryData<SalesDealOptions>(OPTIONS_KEY);
      await queryClient.cancelQueries({ queryKey: OPTIONS_KEY });
      queryClient.setQueryData(OPTIONS_KEY, options);
      try {
        return (await unwrapData(replaceSalesDealOptions(options))) ?? options;
      } catch (error) {
        if (previous) queryClient.setQueryData(OPTIONS_KEY, previous);
        throw stageInUseError(
          error,
          previous,
          options,
          queryClient.getQueryData<SalesDeal[]>(LIST_KEY),
        );
      }
    },
    onSuccess: (saved) => queryClient.setQueryData(OPTIONS_KEY, saved),
  });
}
