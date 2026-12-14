import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import {
  createAdvertisementContract,
  deleteAdvertisementContractProduct,
  getAdvertisementContract,
  issueAdvertisementContractBusinessAccount,
  listAdvertisementContracts,
  listAdvertisementExposures,
  updateAdvertisementContractPaymentAmount,
  updateAdvertisementContractStatus,
  type ChangeAdminAdvertisementContractPaymentAmountRequest,
  type ChangeAdminAdvertisementContractStatusRequestStatus,
  type CreateAdminAdvertisementContractRequest,
  type ListAdvertisementContractsParams,
  type ListAdvertisementContractsSourceItem,
  type ListAdvertisementContractsStatusItem,
} from '@ogonggo/api/src/admin';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';
import { PAID_CONTRACT_SOURCES } from '../lib/contract';

/**
 * 광고 계약(BE LC-3583·3584, `비즈니스 > 광고 계약`). 광고 신청 폼으로 들어온 신청, 기업회원 공고 등록이 만든 계약, 세일즈가
 * 딜에서 만든 어드민 등록 계약(LC-3730)이다. 광고 문의(`advertisement-inquiries`)와는 별개다.
 */
const LIST_KEY = ['admin', 'advertisement-contracts'] as const;
const detailKey = (contractId: number) => [...LIST_KEY, 'detail', contractId] as const;

/** 목록 필터. URL 쿼리 그대로라 대부분 문자열이고, 빈 문자열은 전체다. 경로와 상태는 여러 개다(그중 하나). */
export interface ContractListFilters {
  page: number;
  sources: ListAdvertisementContractsSourceItem[];
  status: ListAdvertisementContractsStatusItem[];
  promotionTarget: string;
  category: string;
  companyName: string;
  /** 신청일 시작·끝(`YYYY-MM-DD`, 양끝 포함). */
  createdFrom: string;
  createdTo: string;
}

export function useContractList(filters: ContractListFilters) {
  const { sources, status, ...rest } = filters;
  return useQuery({
    // 다음 페이지를 받는 동안 지금 페이지를 그대로 둔다. 비우면 표와 페이지 번호가 사라져 1페이지로 돌아간 것처럼 보인다.
    placeholderData: keepPreviousData,
    queryKey: [...LIST_KEY, 'list', filters],
    queryFn: () =>
      unwrapData(
        listAdvertisementContracts({
          // 값은 화면 선택지에서 오므로 스펙의 enum 과 같다.
          ...(omitEmpty(rest) as Omit<ListAdvertisementContractsParams, 'source' | 'status'>),
          source: sources.length > 0 ? sources : undefined,
          status: status.length > 0 ? status : undefined,
        }),
      ),
  });
}

/**
 * 처리할 유료 광고 신청 수(신청 · 협의 중). 메뉴 `유료 광고 신청` 옆 숫자다(2026-11-10 사용자). 반려는 끝난 일이라 세지
 * 않는다. 목록 키 아래에 두어 상태를 바꾸면(목록 무효화) 숫자도 다시 읽는다. 한 건만 받아 전체 건수만 읽는다. 그 목록과 같은
 * 경로(신청 폼, 어드민 등록)를 센다.
 */
export function usePendingApplicationCount() {
  return useQuery({
    queryKey: [...LIST_KEY, 'pending-application-count'],
    queryFn: async () => {
      const page = await unwrapData(
        listAdvertisementContracts({
          source: PAID_CONTRACT_SOURCES,
          status: ['REQUESTED', 'NEGOTIATING'],
          page: 1,
          size: 1,
        }),
      );
      return page?.pageInfo.totalElements;
    },
  });
}

/**
 * 회사명으로 찾은 광고 계약(최신 신청 순 20건). 배너 노출의 `연결 계약` 고르기와 딜의 `기존 계약 연결` 이 쓴다. 회사명이 비면
 * 최근 계약이다.
 *
 * `sources` 를 주면 그 경로만 찾는다. 딜은 유료 계약 경로(`PAID_CONTRACT_SOURCES`)만 넘긴다. 배너는 넘기지 않아 경로를 거르지
 * 않고 예전처럼 모든 경로가 나온다.
 */
export function useContractSearch(
  companyName: string,
  sources?: ListAdvertisementContractsSourceItem[],
) {
  const keyword = companyName.trim();
  return useQuery({
    queryKey: [...LIST_KEY, 'search', keyword, sources ?? 'all'],
    queryFn: async () =>
      (
        await unwrapData(
          listAdvertisementContracts({
            companyName: keyword || undefined,
            source: sources,
            size: 20,
          }),
        )
      )?.items ?? [],
  });
}

export function useContract(contractId: number) {
  return useQuery({
    queryKey: detailKey(contractId),
    queryFn: () => unwrapData(getAdvertisementContract(contractId)),
    enabled: Number.isInteger(contractId),
  });
}

/** 딜 목록과 리드 상세·보드 카드의 키(`entities/sales-deal`, `entities/sales-lead`). 딜에 연결하면 딜 응답과 변경 메모가 바뀐다. */
const SALES_DEALS_KEY = ['admin', 'sales-deals'] as const;
const SALES_LEADS_KEY = ['admin', 'sales-leads'] as const;

/**
 * 어드민 등록 계약 만들기(`POST`, LC-3730). 처음부터 승인이고 상품을 함께 붙인다. `salesDealId` 를 주면 같은 트랜잭션에서 그
 * 딜에 연결하고 딜 변경 메모를 남긴다. 딜에 이미 계약이 있으면 409 `SALES_DEAL_ADVERTISEMENT_CONTRACT_ALREADY_LINKED` 이고 아무것도
 * 만들지 않는다. 만든 계약 id 를 준다.
 */
export function useCreateContract() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateAdminAdvertisementContractRequest) =>
      (await unwrapData(createAdvertisementContract(body)))?.id,
    onSuccess: (_id, body) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: LIST_KEY }),
        ...(body.salesDealId == null
          ? []
          : [
              queryClient.invalidateQueries({ queryKey: SALES_DEALS_KEY }),
              queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
            ]),
      ]),
  });
}

/**
 * 쓰기가 끝나면 상세와 목록을 다시 받는다. 목록 칸(상태, 금액)도 바뀐다. 딜과 리드 응답도 계약의 상태·결제·상품을 실어
 * (LC-3740) 매출과 타임라인이 그것으로 계산되므로 함께 다시 받는다.
 */
function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: LIST_KEY }),
      queryClient.invalidateQueries({ queryKey: SALES_DEALS_KEY }),
      queryClient.invalidateQueries({ queryKey: SALES_LEADS_KEY }),
    ]);
}

/**
 * 상태 변경. 비즈니스 공고 계약은 승인·진행 중·완료 사이에서만 바뀌고(LC-3740) 그 밖은 409
 * `ADVERTISEMENT_CONTRACT_FOLLOWS_REVIEW` 다.
 */
export function useChangeContractStatus(contractId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (status: ChangeAdminAdvertisementContractStatusRequestStatus) =>
      unwrapData(updateAdvertisementContractStatus(contractId, { status })),
    onSuccess: invalidate,
  });
}

/**
 * 결제(LC-3740). 결제 금액·결제 완료·결제일을 한 번에 보낸다(셋 다 필수). 금액 `null` 은 금액 없음, 0 은 0원이고 결제일
 * `null` 은 지우기다.
 */
export function useChangePayment(contractId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (payment: ChangeAdminAdvertisementContractPaymentAmountRequest) =>
      unwrapData(updateAdvertisementContractPaymentAmount(contractId, payment)),
    onSuccess: invalidate,
  });
}

/**
 * 신청 이메일로 비즈니스 계정을 만들고, 그 이메일로 낸 비회원 신청을 모두 그 계정에 붙인다(BE LC-3600). 같은 이메일의 활성
 * 비즈니스 회원이 있으면 새로 만들지 않고 연결만 한다. 새로 만들었을 때만 임시 비밀번호가 응답과 메일로 간다.
 */
export function useIssueBusinessAccount(contractId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () => unwrapData(issueAdvertisementContractBusinessAccount(contractId)),
    onSuccess: invalidate,
  });
}

export function useRemoveContractProduct(contractId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (contractProductId: number) =>
      unwrapData(deleteAdvertisementContractProduct(contractId, contractProductId)),
    onSuccess: invalidate,
  });
}

/**
 * 이 계약에 걸린 노출. 노출 목록은 상품(자리)별로만 부를 수 있어 계약에 붙인 상품마다 `?productId=&contractId=` 를 불러
 * 모은다(PRD 4절). 같은 상품을 여러 번 붙였으면 한 번만 부른다. 노출 키 아래에 두어 배너 세팅에서 바꾸면 함께 다시 받는다.
 */
export function useContractExposures(contractId: number, productIds: number[]) {
  const unique = [...new Set(productIds)];
  return useQueries({
    queries: unique.map((productId) => ({
      queryKey: ['admin', 'advertisement-exposures', productId, contractId],
      queryFn: async () =>
        (await unwrapData(listAdvertisementExposures({ productId, contractId, size: 100 })))
          ?.items ?? [],
    })),
    combine: (results) => ({
      data: results.flatMap((result) => result.data ?? []),
      isPending: results.some((result) => result.isPending),
      isError: results.some((result) => result.isError),
    }),
  });
}
