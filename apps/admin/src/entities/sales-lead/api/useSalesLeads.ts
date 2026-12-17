import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  changeSalesLeadKind,
  changeSalesLeadStage,
  createSalesLead,
  createSalesLeadTimelineNote,
  deleteSalesLead,
  deleteSalesLeads,
  dismissSalesLeadMemberCandidate,
  getSalesLead,
  getSalesLeadStageCounts,
  importCompanyMembersAsSalesLeads,
  importSalesLeadCsv,
  linkSalesLeadMember,
  listCompanyMembers,
  listGeneralMembers,
  listSalesLeads,
  listUnlinkedCompanyMembers,
  replaceSalesLead,
  unlinkSalesLeadMember,
  type AdminSalesLeadDetailResponse,
  type AdminSalesLeadKindRequest,
  type AdminSalesLeadMemberImportResponse,
  type AdminSalesLeadStageRequest,
  type CreateAdminSalesLeadRequest,
  type GetSalesLeadStageCountsParams,
  type ImportSalesLeadCsvDuplicatePolicy,
  type AdminSalesLeadSummaryResponse,
  type ReplaceAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';
import { companyCandidates } from '@/entities/sales-lead/model/companyCandidates';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';
import { companySearchKeyword, normalizeCompanyName } from '@/shared/lib/companyName';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';

/**
 * 리드·고객사(`sales_lead`, 구분 `kind` 가 `LEAD`·`CUSTOMER`). 한 행 = 영업 대상 담당자 한 명이고, 회사는 글자로만 있다.
 * 리드와 고객사는 한 표라 목록·상세·변경 경로가 같고 구분 조건만 다르다.
 *
 * 변경은 낙관적으로 하지 않는다(보드의 칸 옮기기만 예외이고 `entities/sales-board` 에 있다). 성공하면 `ALL_KEY` 아래를
 * 모두 다시 읽는다 — 목록 칸(마지막 컨택일·회원 상태·가입)과 단계 탭·필터 칩 숫자가 상세에서 바꾼 값에 따라 함께 달라지고,
 * 구분을 바꾸면 행이 리드 목록에서 고객사 목록으로 옮겨 가기 때문이다. 보드 쿼리도 이 키 아래라 함께 다시 읽힌다.
 */
const ALL_KEY = ['admin', 'sales-leads'] as const;

/**
 * 화면 필터. URL 쿼리 그대로라 모두 문자열이고 빈 문자열은 조건 없음이다. `kind` 는 `LEAD`·`CUSTOMER`,
 * `stageOptionId`·`managerUserId` 는 id 글자, `joined`·`hasActiveDeal` 은 `true`·`false` 글자다.
 */
export type SalesLeadListFilters = {
  page: number;
  kind: string;
  stageOptionId: string;
  keyword: string;
  memberStatus: string;
  managerUserId: string;
  joined: string;
  hasActiveDeal: string;
};

/**
 * 값은 화면 선택지에서 오므로 스펙과 같다. 숫자·불리언도 URL 에는 글자로 실리므로 글자 그대로 넘긴다. 생성 함수의 URL
 * 빌더는 값을 `String()` 으로 싣는다.
 */
const toParams = <P>(filters: Record<string, string | number>) =>
  omitEmpty(filters) as unknown as P;

/** 단계 탭 숫자. 목록 조건에서 단계만 뺀 조건으로 센다. 서버가 지우지 않은 단계 전부를 옵션 순서대로 준다. */
export function useSalesLeadStageCounts(
  filters: Omit<SalesLeadListFilters, 'page' | 'stageOptionId'>,
) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'stage-counts', filters],
    queryFn: () =>
      unwrapData(getSalesLeadStageCounts(toParams<GetSalesLeadStageCountsParams>(filters))),
  });
}

export function useSalesLeadDetail(salesLeadId: number) {
  return useQuery({
    queryKey: [...ALL_KEY, 'detail', salesLeadId],
    queryFn: () => unwrapData(getSalesLead(salesLeadId)),
    enabled: Number.isInteger(salesLeadId),
  });
}

/** 성공하면 리드·고객사 화면 전체를 다시 읽는 변경. */
function useSalesLeadMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

/** 추가. 같은 회사 사람 추가도 회사명을 채워 이걸로 한다. 중복은 서버가 막지 않는다. */
export function useCreateSalesLead() {
  return useSalesLeadMutation((body: CreateAdminSalesLeadRequest) =>
    unwrapData(createSalesLead(body)),
  );
}

/**
 * 수정. 통째로 바꾸므로 보내지 않은 선택 칸은 지워진다(서버 규칙). 구분은 `useChangeSalesLeadKind` 로 바꾼다. 리드
 * 단계는 수정이 받지 않아 단계 바꾸기(`useChangeSalesLeadStageById`)로 바꾼다.
 */
export function useReplaceSalesLead(salesLeadId: number) {
  return useSalesLeadMutation((body: ReplaceAdminSalesLeadRequest) =>
    unwrapData(replaceSalesLead(salesLeadId, body)),
  );
}

/**
 * 다른 행 하나를 통째로 바꾼다. 그 행의 상세를 먼저 서버에서 새로 읽고 `toBody` 로 보낼 본문을 만든다 — PUT 이 통째로
 * 바꾸므로 상세 없이 보내면 그 행의 나머지 칸이 지워진다. 상세 모달의 같은 회사 사람 묶기(회사명만 이 사람 것으로)에 쓴다.
 * 행 id 는 고르는 순간에야 알아서 호출할 때 받는다.
 */
export function useReplaceSalesLeadFromDetail() {
  return useSalesLeadMutation(
    async ({
      salesLeadId,
      toBody,
    }: {
      salesLeadId: number;
      toBody: (detail: AdminSalesLeadDetailResponse) => ReplaceAdminSalesLeadRequest;
    }) => {
      const detail = await unwrapData(getSalesLead(salesLeadId));
      if (!detail) throw new Error('리드·고객사를 찾을 수 없습니다.');
      return unwrapData(replaceSalesLead(salesLeadId, toBody(detail)));
    },
  );
}

/**
 * 소프트 삭제. 오공고 회원 연결도 함께 끊긴다.
 *
 * 지운 행의 상세는 다시 읽지 않는다. 상세 모달이 열린 채 다시 읽으면 404 를 세 번 되풀이한 뒤에야 끝나서 삭제 성공 뒤
 * 모달이 닫히기까지 수 초가 걸린다. 목록과 숫자만 다시 읽는다.
 */
export function useDeleteSalesLead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (salesLeadId: number) => deleteSalesLead(salesLeadId),
    onSuccess: (_data, salesLeadId) =>
      queryClient.invalidateQueries({
        queryKey: ALL_KEY,
        predicate: (query) =>
          !(query.queryKey[2] === 'detail' && query.queryKey[3] === salesLeadId),
      }),
  });
}

/** 여러 건 삭제 한 번에 보낼 수 있는 행 수(서버 한도). */
export const MAX_SALES_LEADS_PER_DELETE = 500;

/**
 * 여러 건 소프트 삭제(한 트랜잭션, 500건까지). 없거나 이미 지운 id 는 서버가 건너뛰고 수를 돌려준다. 한 건 삭제처럼 지운 행의
 * 상세는 다시 읽지 않고 목록과 숫자만 다시 읽는다.
 */
export function useDeleteSalesLeads() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (salesLeadIds: number[]) => unwrapData(deleteSalesLeads({ salesLeadIds })),
    onSuccess: (_data, salesLeadIds) =>
      queryClient.invalidateQueries({
        queryKey: ALL_KEY,
        predicate: (query) =>
          !(query.queryKey[2] === 'detail' && salesLeadIds.includes(query.queryKey[3] as number)),
      }),
  });
}

/**
 * 여러 건을 차례로 바꾸는 한 번의 최대 행 수. 여러 건 삭제의 서버 한도와 같다. 백엔드에 일괄 변경 API 가 없어 화면이 행마다
 * 부르므로 한 번에 너무 많이 보내지 않게 막는다(2026-12-17).
 */
export const MAX_SALES_LEADS_PER_BULK = 500;

/** 여러 건 차례로 바꾸기의 결과. 실패는 행 id 와 서버 문구다. */
export interface SalesLeadBulkResult {
  succeeded: number;
  failed: { salesLeadId: number; message: string }[];
}

/**
 * 행마다 `save` 를 하나씩 차례로 부른다. 백엔드에 여러 건을 한 번에 바꾸는 경로가 없어서다 — 단계 바꾸기는 행마다 그 리드
 * 타임라인에 상태변경 메모가 남는 기존 동작을 그대로 쓴다. 한 행이 실패해도 멈추지 않고 실패 목록에 적은 뒤 다음 행으로
 * 간다. 한 행이 끝날 때마다 끝낸 수를 `onProgress` 로 알린다. `MAX_SALES_LEADS_PER_BULK` 를 넘으면 아무것도 보내지 않고 던진다.
 *
 * 훅 밖에서도 쓴다(AI 비서 `features/ai-assistant`). 캐시 갱신은 부르는 쪽이 끝난 뒤 한 번 한다.
 */
export async function changeSalesLeadsOneByOne(
  salesLeadIds: readonly number[],
  save: (salesLeadId: number) => Promise<unknown>,
  onProgress?: (done: number) => void,
): Promise<SalesLeadBulkResult> {
  if (salesLeadIds.length > MAX_SALES_LEADS_PER_BULK) {
    throw new Error(`한 번에 ${MAX_SALES_LEADS_PER_BULK}건까지 바꿀 수 있습니다.`);
  }
  const result: SalesLeadBulkResult = { succeeded: 0, failed: [] };
  for (const [index, salesLeadId] of salesLeadIds.entries()) {
    try {
      await save(salesLeadId);
      result.succeeded += 1;
    } catch (error) {
      result.failed.push({
        salesLeadId,
        message:
          serverErrorMessage(error) ?? (error instanceof Error ? error.message : String(error)),
      });
    }
    onProgress?.(index + 1);
  }
  return result;
}

/**
 * 구분 바꾸기(리드 ↔ 고객사). 같은 행의 구분만 바뀌고 단계·메모·회원 연결은 그대로다. 응답은 바뀐 상세다.
 */
export function useChangeSalesLeadKind(salesLeadId: number) {
  return useSalesLeadMutation((body: AdminSalesLeadKindRequest) =>
    unwrapData(changeSalesLeadKind(salesLeadId, body)),
  );
}

/**
 * 구분 바꾸기를 행 id 를 호출할 때 받아 한다. 세일즈 보드 리드 칸반에서 카드를 구분 칸에 끌어 놓을 때 쓴다. 끌어 놓기 전에는
 * 어느 행인지 몰라 `useChangeSalesLeadKind` 처럼 훅을 만들 때 id 를 받을 수 없다.
 */
export function useChangeSalesLeadKindById() {
  return useSalesLeadMutation(
    ({ salesLeadId, ...body }: AdminSalesLeadKindRequest & { salesLeadId: number }) =>
      unwrapData(changeSalesLeadKind(salesLeadId, body)),
  );
}

/**
 * 리드 영업 단계 바꾸기(`PATCH /sales-leads/{id}/stage`). 세일즈 보드 리드 칸반에서 카드를 단계 칸에 끌어 놓을 때와 리드 표의
 * 단계 칸을 고칠 때 쓰고, 행 id 를 호출할 때 받는다. 서버가 그 리드 타임라인에 상태변경 메모를 남긴다.
 */
export function useChangeSalesLeadStageById() {
  return useSalesLeadMutation(
    ({ salesLeadId, ...body }: AdminSalesLeadStageRequest & { salesLeadId: number }) =>
      unwrapData(changeSalesLeadStage(salesLeadId, body)),
  );
}

/** 오공고 기업 회원 연결·변경. 이미 연결돼 있으면 새 회원으로 바뀐다. */
export function useLinkSalesLeadMember(salesLeadId: number) {
  return useSalesLeadMutation((userId: number) =>
    unwrapData(linkSalesLeadMember(salesLeadId, { userId })),
  );
}

/**
 * 방금 만든 행을 기업 회원에 잇는다. `useLinkSalesLeadMember` 는 행 id 를 훅을 만들 때 받는데, 만든 행의 id 는 저장한
 * 뒤에야 나와서 호출할 때 받는다. 생성과 연결은 서버에서 따로 도는 두 호출이다.
 */
export function useLinkCreatedSalesLeadMember() {
  return useSalesLeadMutation(({ salesLeadId, userId }: { salesLeadId: number; userId: number }) =>
    unwrapData(linkSalesLeadMember(salesLeadId, { userId })),
  );
}

export function useUnlinkSalesLeadMember(salesLeadId: number) {
  return useSalesLeadMutation(() => unlinkSalesLeadMember(salesLeadId));
}

/** 후보 아님. 그 회원은 이 행의 후보와 필터 칩 숫자에서 빠진다. */
export function useDismissSalesLeadMemberCandidate(salesLeadId: number) {
  return useSalesLeadMutation((userId: number) =>
    unwrapData(dismissSalesLeadMemberCandidate(salesLeadId, { userId })),
  );
}

/**
 * CSV 가져오기. 한 행이라도 잘못되면 아무것도 넣지 않고 400 의 message 에 행별 문제를 담는다(서버 규칙).
 * 이미 있는 사람과 같은 행은 `duplicatePolicy` 대로 건너뛰거나 덮어쓰거나 새로 만든다(LC-3707). 정책은 스펙대로 쿼리에 싣는다.
 */
export function useImportSalesLeadCsv() {
  return useSalesLeadMutation(
    ({
      file,
      duplicatePolicy,
    }: {
      file: File;
      duplicatePolicy: ImportSalesLeadCsvDuplicatePolicy;
    }) => unwrapData(importSalesLeadCsv({ file }, { duplicatePolicy })),
  );
}

/** 끝까지 읽는 페이지 수 한도. 100건씩 50쪽, 5,000행이다. 넘으면 앞의 것만 본다. */
const MAX_ALL_PAGES = 50;

/**
 * 지우지 않은 리드·고객사 전부(구분 무관). CSV 가져오기 미리보기가 파일 행과 이미 있는 사람을 맞춰 보는 데만 쓴다 —
 * 서버가 같은 규칙으로 판단하므로 미리보기는 안내일 뿐이다. 100건씩 끝까지 읽는다.
 */
export function useAllSalesLeads(enabled: boolean) {
  return useQuery({
    queryKey: [...ALL_KEY, 'all'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const rows: AdminSalesLeadSummaryResponse[] = [];
      for (let page = 1; page <= MAX_ALL_PAGES; page += 1) {
        const data = await unwrapData(listSalesLeads({ page, size: MAX_PAGE_SIZE }));
        rows.push(...(data?.items ?? []));
        if (!data || page >= data.pageInfo.totalPages) break;
      }
      return rows;
    },
  });
}

/** 서버가 한 페이지에 주는 최대 건수(`size` 최대 100). */
const MAX_PAGE_SIZE = 100;

/**
 * 담당자 선택 목록. 담당자는 관리자 회원이어야 해서(서버 규칙) 일반 회원 목록을 `role=ADMIN` 으로 거른다.
 * 이름이 없으면 닉네임, 그것도 없으면 이메일을 라벨로 쓴다.
 */
export function useSalesManagerOptions() {
  return useQuery({
    queryKey: ['admin', 'sales-managers'],
    queryFn: () => unwrapData(listGeneralMembers({ role: 'ADMIN', size: MAX_PAGE_SIZE })),
    select: (data) =>
      (data?.items ?? []).map((member) => ({
        value: String(member.userId),
        label: member.name ?? member.nickname ?? member.email ?? `회원 ${member.userId}`,
      })),
  });
}

/** 회원 연결 대화상자의 기업 회원 검색. 검색어가 있을 때만 부른다. */
export function useSalesLeadMemberSearch(keyword: string) {
  const trimmed = keyword.trim();
  // 전화번호는 `keyword` 가 찾지 못한다. 숫자·하이픈·공백뿐인 7자리 이상이면 전화번호로 보고 `phone` 으로 찾는다.
  // `phone` 은 숫자만 담당자 전화번호와 견주는 같은 값 찾기다(LC-3704).
  const isPhone = /^[\d\-\s]+$/.test(trimmed) && trimmed.replace(/\D/g, '').length >= 7;
  return useQuery({
    queryKey: ['admin', 'sales-lead-member-search', trimmed],
    queryFn: () =>
      unwrapData(
        listCompanyMembers(isPhone ? { phone: trimmed, size: 20 } : { keyword: trimmed, size: 20 }),
      ),
    enabled: trimmed !== '',
  });
}

/** 세일즈 보드 입력줄에서 확정한 메모 한 건. 비어 있는 부분은 저장하지 않는다. */
export interface SalesNoteSave {
  salesLeadId: number;
  activity: { contactedDate: string; content: string } | null;
  nextAction: { date: string | null; text: string } | null;
  /** 바꿀 리드 단계. */
  stageOptionId: number | null;
}

/**
 * 메모 확정(시안 ③의 Enter). 컨택 기록 추가, 다음 일정 추가, 리드 단계 바꾸기를 차례로 보낸다. 리드와 고객사는 한 행이라 고객사
 * 카드도 같은 리드 경로(`/sales-leads/{id}/...`)로 저장한다.
 *
 * 서버에 셋을 한 번에 받는 경로가 없어 따로 부른다 — 기록(`RECORD`) 메모 `POST`, 예정(`SCHEDULED`) 메모 `POST`, 단계
 * `PATCH .../stage`(서버가 상태변경 메모를 남긴다). 앞의 것이 저장된 뒤 뒤의 것이 실패하면 앞의 것만 남는다. 그때는 오류에 그렇게 적어 운영자가 상세에서 직접 고치게 한다. 예정 메모는 날짜가 필수라(서버 규칙) 날짜 없는 다음 액션은 보내지 않고 오류로 알린다.
 */
export function useSaveSalesNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ salesLeadId, activity, nextAction, stageOptionId }: SalesNoteSave) => {
      if (nextAction && !nextAction.date) {
        throw new Error('다음 액션은 날짜를 정해야 저장할 수 있습니다.');
      }
      let saved = 0;
      try {
        if (activity) {
          await unwrapData(
            createSalesLeadTimelineNote(salesLeadId, {
              type: 'RECORD',
              date: activity.contactedDate,
              channelOptionIds: [],
              content: activity.content,
            }),
          );
          saved += 1;
        }
        if (nextAction?.date) {
          await unwrapData(
            createSalesLeadTimelineNote(salesLeadId, {
              type: 'SCHEDULED',
              date: nextAction.date,
              channelOptionIds: [],
              content: nextAction.text,
            }),
          );
          saved += 1;
        }
        if (stageOptionId !== null) {
          await unwrapData(changeSalesLeadStage(salesLeadId, { stageOptionId }));
        }
      } catch (error) {
        if (saved === 0) throw error;
        throw new Error(
          '일부만 저장했습니다. 상세에서 기록·다음 일정·단계를 확인하고 빠진 것을 직접 고쳐 주세요.',
          { cause: error },
        );
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

/** 이름 비교용. 앞뒤 공백을 떼고 대소문자를 가리지 않는다. */
const sameName = (a: string | undefined, b: string) => (a ?? '').trim().toLowerCase() === b;

/**
 * 같은 회사명·이름의 행. 리드와 고객사를 함께 본다 — 같은 사람이 구분만 달리 두 번 들어가는 것도 중복이다. 서버는 중복을
 * 막지 않아 저장 전에 알리는 데만 쓴다. 회사는 법인 표기·공백을 뺀 값으로(`normalizeCompanyName`) 이름은 정확히 같은
 * 행을 고른다. 회사명과 이름이 모두 있을 때만 부르고, 입력이 멈춘 뒤에 부른다. 행마다 `kind` 가 있어 화면이 구분별로 셀 수
 * 있다.
 */
export function useSalesLeadDuplicates(companyName: string, name: string, enabled: boolean) {
  const company = useDebouncedValue(companyName);
  const person = useDebouncedValue(name.trim().toLowerCase());
  const key = normalizeCompanyName(company);
  const keyword = companySearchKeyword(company);
  return useQuery({
    queryKey: [...ALL_KEY, 'duplicates', keyword, key, person],
    queryFn: () => unwrapData(listSalesLeads({ keyword, size: MAX_PAGE_SIZE })),
    select: (data) =>
      (data?.items ?? []).filter(
        (lead) => normalizeCompanyName(lead.companyName) === key && sameName(lead.name, person),
      ),
    enabled: enabled && key !== '' && keyword !== '' && person !== '',
  });
}

/**
 * 리드·고객사 찾기(이름·회사명 등, 서버 `keyword`). 구분은 가리지 않는다. 상세의 같은 회사 사람 묶기에서 이미 등록된
 * 사람을 고를 때 쓴다. 입력이 멈춘 뒤에 부르고, 글자가 없으면 부르지 않는다.
 */
export function useSalesLeadSearch(keyword: string) {
  const typed = useDebouncedValue(keyword.trim(), 300);
  return useQuery({
    queryKey: [...ALL_KEY, 'search', typed],
    queryFn: () => unwrapData(listSalesLeads({ keyword: typed, size: 20 })),
    enabled: typed !== '',
  });
}

/**
 * 회사명 자동완성 후보. 리드·고객사 목록을 `keyword` 로 한 번에 100건까지 가져와 같은 회사끼리 묶는다
 * (`companyCandidates`). 구분은 가리지 않는다 — 회사는 리드든 고객사든 같은 회사다. 100건을 넘는 회사가 없으면 모두
 * 뜬다. 입력이 멈춘 뒤에 부르고, 글자가 없으면 부르지 않는다.
 */
export function useSalesLeadCompanyCandidates(companyName: string, enabled: boolean) {
  const typed = useDebouncedValue(companyName, 300);
  const keyword = companySearchKeyword(typed);
  return useQuery({
    queryKey: [...ALL_KEY, 'company-candidates', keyword],
    queryFn: () => unwrapData(listSalesLeads({ keyword, size: MAX_PAGE_SIZE })),
    select: (data) =>
      companyCandidates(
        (data?.items ?? []).map((lead) => lead.companyName),
        typed,
      ),
    enabled: enabled && keyword !== '',
  });
}

/** 리드에 없는 비즈니스 회원 목록의 한 페이지 크기. */
export const UNLINKED_MEMBERS_PAGE_SIZE = 20;

/**
 * 리드에 없는 비즈니스 회원(LC-3707). 어느 리드·고객사 행에도 연결되지 않은 가입 회원이다. 리드를 만들거나 연결하면 이
 * 목록에서 빠지므로 리드·고객사 키 아래에 두어 함께 다시 읽는다.
 */
export function useUnlinkedCompanyMembers(keyword: string, page: number) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'unlinked-company-members', keyword, page],
    queryFn: () =>
      unwrapData(
        listUnlinkedCompanyMembers({
          keyword: keyword || undefined,
          page,
          size: UNLINKED_MEMBERS_PAGE_SIZE,
        }),
      ),
  });
}

/** 일괄 추가 대상. 고른 회원이거나, 검색어에 맞는 회원 전부다. */
export type AddMembersTarget = { userIds: number[] } | { all: true; keyword: string };

/** 검색어에 맞는 리드에 없는 회원 id 전부. 100명씩 끝까지 읽는다(한도 `MAX_ALL_PAGES` 쪽). */
async function allUnlinkedMemberIds(keyword: string): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 1; page <= MAX_ALL_PAGES; page += 1) {
    const data = await unwrapData(
      listUnlinkedCompanyMembers({ keyword: keyword || undefined, page, size: MAX_PAGE_SIZE }),
    );
    ids.push(...(data?.items ?? []).map((member) => member.userId));
    if (!data || page >= data.pageInfo.totalPages) break;
  }
  return ids;
}

/** 회원 옮기기 한 번에 보낼 수 있는 회원 수(서버 한도). */
const MAX_MEMBERS_PER_REQUEST = 500;

/**
 * 회원 값으로 리드를 만들고 그 회원과 잇는다. 서버 한도(500명)에 맞춰 나눠 차례로 보내고 결과를 더한다. 중간에 실패하면
 * 앞에서 보낸 묶음은 이미 들어갔다 — 다시 누르면 이미 연결된 회원은 서버가 건너뛴다.
 *
 * 훅 밖에서도 쓴다(AI 비서 `features/ai-assistant`). 캐시 갱신은 부르는 쪽이 한다.
 */
export async function addSalesLeadsFromMembers(target: AddMembersTarget) {
  const userIds = 'userIds' in target ? target.userIds : await allUnlinkedMemberIds(target.keyword);
  const total: AdminSalesLeadMemberImportResponse = {
    createdCount: 0,
    linkedCount: 0,
    skippedCount: 0,
  };
  for (let start = 0; start < userIds.length; start += MAX_MEMBERS_PER_REQUEST) {
    const result = await unwrapData(
      importCompanyMembersAsSalesLeads({
        userIds: userIds.slice(start, start + MAX_MEMBERS_PER_REQUEST),
      }),
    );
    total.createdCount += result?.createdCount ?? 0;
    total.linkedCount += result?.linkedCount ?? 0;
    total.skippedCount += result?.skippedCount ?? 0;
  }
  return { ...total, requested: userIds.length };
}

export function useAddSalesLeadsFromMembers() {
  return useSalesLeadMutation(addSalesLeadsFromMembers);
}
