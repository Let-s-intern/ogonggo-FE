import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSalesLead,
  createSalesLeadActivity,
  deleteSalesLead,
  deleteSalesLeadActivity,
  dismissSalesLeadMemberCandidate,
  getSalesLead,
  getSalesLeadMemberCandidateCounts,
  getSalesLeadStageCounts,
  importSalesLeadCsv,
  linkSalesLeadMember,
  listSalesLeads,
  replaceSalesLead,
  replaceSalesLeadActivity,
  unlinkSalesLeadMember,
  type AdminSalesLeadSummaryResponse,
  type CreateAdminSalesLeadRequest,
  type ListSalesLeadsParams,
  type ReplaceAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';
import { companySearchKeyword, normalizeCompanyName } from '@/shared/lib/companyName';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';

/**
 * 영업 리드(`비즈니스 > 회원 > 리드`, 백엔드 LC-3686). 리드 한 행 = 영업 대상 담당자 한 명이고, 회사는 글자로만 있다.
 *
 * 변경은 낙관적으로 하지 않는다. 성공하면 `ALL_KEY` 아래를 모두 다시 읽는다 — 목록 칸(마지막 컨택일·회원 상태)과
 * 단계 탭 숫자·후보 배너 숫자가 상세에서 바꾼 값에 따라 함께 달라지기 때문이다.
 */
const ALL_KEY = ['admin', 'sales-leads'] as const;

/** 화면 필터. URL 쿼리 그대로라 모두 문자열이고 빈 문자열은 조건 없음이다. */
export type SalesLeadListFilters = {
  page: number;
  stage: string;
  keyword: string;
  memberStatus: string;
};

export function useSalesLeadList(filters: SalesLeadListFilters) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'list', filters],
    // 값은 화면 선택지에서 오므로 스펙의 enum 과 같다.
    queryFn: () => unwrapData(listSalesLeads(omitEmpty(filters) as ListSalesLeadsParams)),
  });
}

/** 단계 탭 숫자. 검색어·회원 필터와 상관없이 지우지 않은 리드 전체를 센다(서버 규칙). */
export function useSalesLeadStageCounts() {
  return useQuery({
    queryKey: [...ALL_KEY, 'stage-counts'],
    queryFn: () => unwrapData(getSalesLeadStageCounts()),
  });
}

/** 오공고 회원 후보 배너 숫자. 사람 후보와 회사 후보(사업자등록번호만 같음)를 따로 센다. */
export function useSalesLeadMemberCandidateCounts() {
  return useQuery({
    queryKey: [...ALL_KEY, 'member-candidate-counts'],
    queryFn: () => unwrapData(getSalesLeadMemberCandidateCounts()),
  });
}

export function useSalesLeadDetail(salesLeadId: number) {
  return useQuery({
    queryKey: [...ALL_KEY, 'detail', salesLeadId],
    queryFn: () => unwrapData(getSalesLead(salesLeadId)),
  });
}

/** 성공하면 리드 화면 전체를 다시 읽는 변경. */
function useSalesLeadMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

export function useCreateSalesLead() {
  return useSalesLeadMutation((body: CreateAdminSalesLeadRequest) =>
    unwrapData(createSalesLead(body)),
  );
}

/** 수정·단계 이동. 통째로 바꾸므로 보내지 않은 선택 칸은 지워진다(서버 규칙). */
export function useReplaceSalesLead(salesLeadId: number) {
  return useSalesLeadMutation((body: ReplaceAdminSalesLeadRequest) =>
    unwrapData(replaceSalesLead(salesLeadId, body)),
  );
}

export function useDeleteSalesLead() {
  return useSalesLeadMutation((salesLeadId: number) => deleteSalesLead(salesLeadId));
}

export interface SalesLeadActivityInput {
  contactedDate: string;
  content: string;
}

export function useCreateSalesLeadActivity(salesLeadId: number) {
  return useSalesLeadMutation((body: SalesLeadActivityInput) =>
    unwrapData(createSalesLeadActivity(salesLeadId, body)),
  );
}

export function useReplaceSalesLeadActivity(salesLeadId: number) {
  return useSalesLeadMutation(
    ({ activityId, ...body }: SalesLeadActivityInput & { activityId: number }) =>
      unwrapData(replaceSalesLeadActivity(salesLeadId, activityId, body)),
  );
}

export function useDeleteSalesLeadActivity(salesLeadId: number) {
  return useSalesLeadMutation((activityId: number) =>
    deleteSalesLeadActivity(salesLeadId, activityId),
  );
}

/** 오공고 기업 회원 연결·변경. 이미 연결돼 있으면 새 회원으로 바뀐다. */
export function useLinkSalesLeadMember(salesLeadId: number) {
  return useSalesLeadMutation((userId: number) =>
    unwrapData(linkSalesLeadMember(salesLeadId, { userId })),
  );
}

export function useUnlinkSalesLeadMember(salesLeadId: number) {
  return useSalesLeadMutation(() => unlinkSalesLeadMember(salesLeadId));
}

/** 후보 아님. 그 회원은 이 리드의 후보와 배너 숫자에서 빠진다. */
export function useDismissSalesLeadMemberCandidate(salesLeadId: number) {
  return useSalesLeadMutation((userId: number) =>
    unwrapData(dismissSalesLeadMemberCandidate(salesLeadId, { userId })),
  );
}

/**
 * CSV 가져오기. 한 행이라도 잘못되면 아무것도 넣지 않고 400 의 message 에 행별 문제를 담는다(서버 규칙).
 * 같은 연락처의 리드가 이미 있으면 건너뛰고 그 수를 `skippedCount` 로 준다.
 */
export function useImportSalesLeadCsv() {
  return useSalesLeadMutation((file: File) => unwrapData(importSalesLeadCsv({ file })));
}

/** 서버가 한 페이지에 주는 최대 건수(`size` 최대 100). */
const BOARD_PAGE_SIZE = 100;

/**
 * 세일즈 보드(칸반)가 보는 리드 전부. 칸반은 페이지가 없어 100건씩 끝 페이지까지 읽는다. 읽는 동안 새 리드가 들어오면
 * 등록 역순이라 한 건이 두 페이지에 걸칠 수 있어 id 로 한 번 거른다.
 */
export function useAllSalesLeads(keyword: string) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'board', keyword],
    queryFn: async () => {
      const rows = new Map<number, AdminSalesLeadSummaryResponse>();
      for (let page = 1; ; page += 1) {
        const data = await unwrapData(
          listSalesLeads({ page, size: BOARD_PAGE_SIZE, ...(keyword ? { keyword } : {}) }),
        );
        for (const item of data?.items ?? []) rows.set(item.id, item);
        if (!data || page >= data.pageInfo.totalPages) break;
      }
      return [...rows.values()];
    },
  });
}

/**
 * 칸반에서 카드를 다른 칸에 놓았을 때의 단계 이동. 서버에 단계만 바꾸는 경로가 없고 수정이 PUT(통째로 교체)이라,
 * 상세를 먼저 읽어 다른 칸을 그대로 두고 단계만 바꿔 보낸다. 목록 항목에는 메모가 없어 목록 값으로 보내면 메모가 지워진다.
 *
 * 카드는 놓자마자 새 칸으로 옮겨 보이고(낙관적), 실패하면 다시 읽어 원래 칸으로 돌린다.
 */
export function useMoveSalesLeadStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ salesLeadId, stage }: { salesLeadId: number; stage: SalesLeadStage }) => {
      const lead = await unwrapData(getSalesLead(salesLeadId));
      if (!lead) throw new Error('리드를 찾을 수 없습니다.');
      return unwrapData(
        replaceSalesLead(salesLeadId, {
          companyName: lead.companyName,
          name: lead.name,
          title: lead.title,
          contactChannel: lead.contactChannel,
          contact: lead.contact,
          source: lead.source,
          category: lead.category,
          websiteUrl: lead.websiteUrl,
          businessNumber: lead.businessNumber,
          stage,
          nextActionDate: lead.nextActionDate,
          nextAction: lead.nextAction,
          memo: lead.memo,
        }),
      );
    },
    onMutate: async ({ salesLeadId, stage }) => {
      const boardKey = [...ALL_KEY, 'board'];
      await queryClient.cancelQueries({ queryKey: boardKey });
      queryClient.setQueriesData<AdminSalesLeadSummaryResponse[]>({ queryKey: boardKey }, (rows) =>
        rows?.map((row) => (row.id === salesLeadId ? { ...row, stage } : row)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

export type SalesLeadStage = ReplaceAdminSalesLeadRequest['stage'];

/** 세일즈 보드 입력줄에서 확정한 메모 한 건. 비어 있는 부분은 바꾸지 않는다. */
export interface SalesNoteSave {
  salesLeadId: number;
  activity: { contactedDate: string; content: string } | null;
  stage: SalesLeadStage | null;
  nextAction: { date: string | null; text: string } | null;
}

/**
 * 메모 확정(시안 ③의 Enter). 컨택 기록 추가, 단계 이동, 다음 액션 변경을 차례로 보낸다.
 *
 * 서버에 셋을 한 번에 받는 경로가 없어 두 번 부른다 — 기록 `POST`, 그다음 단계·다음 액션이 바뀌면 상세를 읽고 `PUT`(통째 교체).
 * 기록이 저장된 뒤 `PUT` 이 실패하면 기록만 남는다. 그때는 오류에 그렇게 적어 운영자가 단계를 직접 고치게 한다.
 */
export function useSaveSalesNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ salesLeadId, activity, stage, nextAction }: SalesNoteSave) => {
      if (activity) {
        await unwrapData(createSalesLeadActivity(salesLeadId, activity));
      }
      if (!stage && !nextAction) return;
      try {
        const lead = await unwrapData(getSalesLead(salesLeadId));
        if (!lead) throw new Error('리드를 찾을 수 없습니다.');
        await unwrapData(
          replaceSalesLead(salesLeadId, {
            companyName: lead.companyName,
            name: lead.name,
            title: lead.title,
            contactChannel: lead.contactChannel,
            contact: lead.contact,
            source: lead.source,
            category: lead.category,
            websiteUrl: lead.websiteUrl,
            businessNumber: lead.businessNumber,
            stage: stage ?? lead.stage,
            nextActionDate: nextAction ? (nextAction.date ?? undefined) : lead.nextActionDate,
            nextAction: nextAction ? nextAction.text : lead.nextAction,
            memo: lead.memo,
          }),
        );
      } catch (error) {
        if (!activity) throw error;
        throw new Error(
          '기록은 저장했지만 단계·다음 액션을 바꾸지 못했습니다. 상세에서 직접 고쳐 주세요.',
          {
            cause: error,
          },
        );
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

/** 이름 비교용. 앞뒤 공백을 떼고 대소문자를 가리지 않는다. */
const sameName = (a: string | undefined, b: string) => (a ?? '').trim().toLowerCase() === b;

/**
 * 같은 회사명·이름의 리드. 서버는 중복을 막지 않아 저장 전에 알리는 데만 쓴다. 회사는 법인 표기·공백을 뺀 값으로
 * (`normalizeCompanyName`) 이름은 정확히 같은 행을 고른다. 회사명과 이름이 모두 있을 때만 부르고, 입력이 멈춘 뒤에
 * 부른다.
 */
export function useSalesLeadDuplicates(companyName: string, name: string, enabled: boolean) {
  const company = useDebouncedValue(companyName);
  const person = useDebouncedValue(name.trim().toLowerCase());
  const key = normalizeCompanyName(company);
  const keyword = companySearchKeyword(company);
  return useQuery({
    queryKey: [...ALL_KEY, 'duplicates', keyword, key, person],
    queryFn: () => unwrapData(listSalesLeads({ keyword, size: 100 })),
    select: (data) =>
      (data?.items ?? []).filter(
        (lead) => normalizeCompanyName(lead.companyName) === key && sameName(lead.name, person),
      ),
    enabled: enabled && key !== '' && keyword !== '' && person !== '',
  });
}
