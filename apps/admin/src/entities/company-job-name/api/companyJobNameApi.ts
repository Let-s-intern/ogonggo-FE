import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addCompanyJobName,
  deleteCompanyJobName,
  listCompanies,
  listCompanyJobNames,
  listJobs,
  listUnmatchedCompanyJobNames,
  updateJobCompanies,
  updateJobCompany,
  type AddAdminCompanyJobNameRequest,
  type AdminCompanyJobNameAddResponse,
  type AdminCompanyJobNamesResponse,
  type AdminCompanyResponse,
  type AdminJobSummaryResponse,
  type AdminUnmatchedJobCompanyNameResponse,
  type ListJobsCompanyLinkStatus,
  type ListJobsParams,
  type ListUnmatchedCompanyJobNamesParams,
} from '@ogonggo/api/src/admin';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';

/*
 * 기업관 회사와 채용공고 연결의 어드민 호출(BE `docs/prd/2026-12-25-company-job-link.md` 7.2).
 *
 * 서버는 공고의 회사를 이름 규칙으로 잇고, 규칙으로 이어지지 않은 공고를 여기 호출로 직접 잇는다. 별칭(공고 회사명)을
 * 더하면 그 이름의 기존 공고와 앞으로의 공고가 모두 이어지고, 공고를 직접 지정하면 그 공고만 이어지고 고정된다.
 *
 * 연결이 바뀌면 공고 목록(`['admin', 'jobs']`)과 이 파일의 조회(`['admin', 'company-job-link']`)를 모두 다시 받는다.
 */

export type CompanyLinkStatus = ListJobsCompanyLinkStatus;
export type CompanyLinkJob = AdminJobSummaryResponse;
export type LinkableCompany = AdminCompanyResponse;
export type CompanyJobNames = AdminCompanyJobNamesResponse;
export type CreatedCompanyJobName = AdminCompanyJobNameAddResponse;
export type UnmatchedJobCompanyName = AdminUnmatchedJobCompanyNameResponse;

const LINK_KEY = ['admin', 'company-job-link'] as const;

export interface CompanyLinkJobFilters {
  page: number;
  keyword: string;
  companyLinkStatus: CompanyLinkStatus;
  recruitmentStatus: string;
  source: string;
}

const toJobParams = (filters: CompanyLinkJobFilters, size?: number) =>
  omitEmpty({ ...filters, sort: 'REGISTERED_AT', ...(size ? { size } : {}) }) as ListJobsParams;

/** 연결 상태로 거른 공고 목록. 기존 관리자 공고 목록에 `companyLinkStatus` 조건을 더한 것이다. */
export function useCompanyLinkJobList(filters: CompanyLinkJobFilters) {
  return useQuery({
    placeholderData: keepPreviousData,
    // `['admin', 'jobs']` 아래에 두어 공고를 고치는 다른 화면의 무효화도 함께 탄다.
    queryKey: ['admin', 'jobs', 'company-link', filters],
    queryFn: () => unwrapData(listJobs(toJobParams(filters))),
  });
}

/** 목록 API 의 페이지 크기 상한이다. */
const ALL_IDS_PAGE_SIZE = 100;

/** 지금 필터에 맞는 공고 id 를 앞에서부터 `limit` 건까지 모은다. 검색 결과 전체를 한 번에 지정할 때 쓴다. */
export async function listCompanyLinkJobIds(
  filters: CompanyLinkJobFilters,
  limit: number,
): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 1; ; page += 1) {
    const data = await unwrapData(listJobs(toJobParams({ ...filters, page }, ALL_IDS_PAGE_SIZE)));
    ids.push(...(data?.items ?? []).map((row) => row.id));
    if (!data || ids.length >= limit || page >= data.pageInfo.totalPages) {
      return ids.slice(0, limit);
    }
  }
}

/** 어느 회사에도 이어지지 않은 공고를 회사명으로 묶은 목록. 공고 수가 많은 순이다. */
export function useUnmatchedJobCompanyNames(params: { page: number; keyword: string }) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...LINK_KEY, 'unmatched', params],
    queryFn: () =>
      unwrapData(
        listUnmatchedCompanyJobNames(omitEmpty(params) as ListUnmatchedCompanyJobNamesParams),
      ),
  });
}

/** 연결할 기업관 회사 검색. 서버가 이름·법인명·별칭에서 찾는다. 검색어가 비면 부르지 않는다. */
export function useCompanySearch(keyword: string) {
  return useQuery({
    queryKey: [...LINK_KEY, 'companies', keyword],
    queryFn: () => unwrapData(listCompanies({ keyword, size: 20 })),
    enabled: keyword.trim().length > 0,
  });
}

/** 회사의 별칭과 별칭별 연결 공고 수. */
export function useCompanyJobNames(companyId: number | null) {
  return useQuery({
    queryKey: [...LINK_KEY, 'names', companyId],
    queryFn: () => unwrapData(listCompanyJobNames(companyId!)),
    enabled: companyId !== null,
  });
}

function useInvalidateLinks() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
    void queryClient.invalidateQueries({ queryKey: LINK_KEY });
  };
}

/**
 * 고른 공고의 회사를 한 번에 정하고 고정한다. `companyId` 가 null 이면 연결 안 함으로 고정한다. 서버는 없는 공고·회사가
 * 하나라도 있으면 아무것도 바꾸지 않는다. `ids` 가 함수면 보내기 직전에 받는다(검색 결과 전체).
 */
export function useAssignJobsCompany() {
  const invalidate = useInvalidateLinks();
  return useMutation({
    mutationFn: async ({
      ids,
      companyId,
    }: {
      ids: number[] | (() => Promise<number[]>);
      companyId: number | null;
    }) => {
      const resolved = typeof ids === 'function' ? await ids() : ids;
      await updateJobCompanies({ ids: resolved, companyId });
      return resolved.length;
    },
    onSuccess: invalidate,
  });
}

/** 공고 한 건의 고정을 풀고 규칙대로 다시 정하게 한다. */
export function useUnlockJobCompany() {
  const invalidate = useInvalidateLinks();
  return useMutation({
    mutationFn: (jobId: number) => unwrapData(updateJobCompany(jobId, { unlock: true })),
    onSuccess: invalidate,
  });
}

/**
 * 별칭 추가. 그 이름의 기존 공고가 같은 요청에서 이어지고 새로 이어진 공고 수가 돌아온다. 이름이 이미 그 회사로 이어지면
 * 400, 다른 별칭과 겹치면 409(`COMPANY_JOB_NAME_DUPLICATED`)이고 이름을 쓰는 회사는 오류 `message` 에 있다.
 */
export function useAddCompanyJobName() {
  const invalidate = useInvalidateLinks();
  return useMutation({
    mutationFn: ({ companyId, ...input }: AddAdminCompanyJobNameRequest & { companyId: number }) =>
      unwrapData(addCompanyJobName(companyId, input)),
    onSuccess: invalidate,
  });
}

/** 별칭 삭제. 그 이름의 공고는 규칙대로 다시 정해진다(직접 지정한 공고는 그대로). */
export function useDeleteCompanyJobName() {
  const invalidate = useInvalidateLinks();
  return useMutation({
    mutationFn: ({ companyId, id }: { companyId: number; id: number }) =>
      unwrapData(deleteCompanyJobName(companyId, id)),
    onSuccess: invalidate,
  });
}
