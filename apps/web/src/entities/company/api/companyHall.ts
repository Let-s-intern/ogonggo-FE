import { notFound } from 'next/navigation';
import {
  getPublicCompany,
  getPublicCompanyHeadcount,
  getPublicCompanyStructure,
  listPublicCompanies,
  listPublicCompanyFinances,
  listPublicCompanyProducts,
  listPublicJobs,
  ListPublicJobsRecruitmentStatus,
  type PageResponseUserCompanySummaryResponse,
  type SuccessResponsePageResponseUserCompanySummaryResponse,
  type SuccessResponsePageResponseUserJobSummaryResponse,
  type SuccessResponseUserCompanyDetailResponse,
  type SuccessResponseUserCompanyFinanceListResponse,
  type SuccessResponseUserCompanyHeadcountResponse,
  type SuccessResponseUserCompanyProductListResponse,
  type SuccessResponseUserCompanyStructureResponse,
  type UserCompanyDetailResponse,
  type UserCompanyFinanceResponse,
  type UserCompanyHeadcountResponse,
  type UserCompanyProductResponse,
  type UserCompanyStructureResponse,
} from '@ogonggo/api';
import type { JobSummary } from '@/entities/job/model/types';

/**
 * 응답의 `null` 을 걷어낸다. 기업관 API 는 값이 없는 필드를 빼지 않고 `null` 로 주는데(공공데이터라 회사마다 비는 칸이 많다),
 * 생성 타입은 그 칸을 `?: T` 로만 적어 화면 코드가 `undefined` 만 거른다. 여기서 한 번 지우면 화면은 타입대로 읽으면 된다.
 * 배열 안의 `null` 은 그대로 둔다 — 지우면 순서와 길이가 달라진다.
 */
function dropNulls<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => dropNulls(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, field]) => field !== null)
        .map(([key, field]) => [key, dropNulls(field)]),
    ) as T;
  }
  return value;
}

export async function fetchCompanyPage(
  page: number,
  keyword: string | undefined,
  size: number,
): Promise<PageResponseUserCompanySummaryResponse | undefined> {
  const body = (await listPublicCompanies({
    page,
    size,
    keyword,
  })) as unknown as SuccessResponsePageResponseUserCompanySummaryResponse;
  return dropNulls(body).data;
}

/** 404 는 `httpClient` 가 `... failed: 404` 로 던진다. 공고 상세(`fetchJobDetail`)와 같은 규칙으로 `notFound()` 로 바꾼다. */
export async function fetchCompany(companyId: number): Promise<UserCompanyDetailResponse> {
  let body: SuccessResponseUserCompanyDetailResponse;
  try {
    body = (await getPublicCompany(
      companyId,
    )) as unknown as SuccessResponseUserCompanyDetailResponse;
  } catch (error) {
    if (error instanceof Error && error.message.endsWith(': 404')) {
      notFound();
    }
    throw error;
  }
  if (!body.data) {
    notFound();
  }
  return dropNulls(body.data);
}

export interface CompanyExtras {
  headcount?: UserCompanyHeadcountResponse;
  finances: UserCompanyFinanceResponse[];
  structure?: UserCompanyStructureResponse;
  products: UserCompanyProductResponse[];
}

/**
 * 상세 아래 섹션들의 값. 넷 중 하나를 받지 못해도 화면은 연다 — 그 섹션만 빈 것으로 그린다.
 * 공공데이터가 회사마다 비어 있는 일이 흔해 섹션 하나의 실패로 화면 전체를 오류로 만들지 않는다.
 */
export async function fetchCompanyExtras(companyId: number): Promise<CompanyExtras> {
  const [headcount, finances, structure, products] = await Promise.allSettled([
    getPublicCompanyHeadcount(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyHeadcountResponse>,
    listPublicCompanyFinances(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyFinanceListResponse>,
    getPublicCompanyStructure(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyStructureResponse>,
    listPublicCompanyProducts(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyProductListResponse>,
  ]);
  return {
    headcount: headcount.status === 'fulfilled' ? dropNulls(headcount.value).data : undefined,
    finances: finances.status === 'fulfilled' ? (dropNulls(finances.value).data?.items ?? []) : [],
    structure: structure.status === 'fulfilled' ? dropNulls(structure.value).data : undefined,
    products: products.status === 'fulfilled' ? (dropNulls(products.value).data?.items ?? []) : [],
  };
}

const JOB_PAGE_SIZE = 100;
const CLOSED_MAX_PAGES = 5;
/**
 * 회사별 공고 조회는 화면 하나에 여러 번 나간다(목록은 카드 수만큼). 6시간 동안 같은 응답을 다시 쓴다(사용자 결정, 2026-12-22).
 * 그 사이 새로 올라오거나 마감된 공고는 채용 중인 공고 카드와 건수에 최대 6시간 늦게 반영된다.
 */
const JOB_CACHE: RequestInit = { next: { revalidate: 6 * 60 * 60 } };

/** 공백만 다른 회사명은 같은 회사로 본다(`현대 자동차` 와 `현대자동차`). */
function sameName(a: string, b: string): boolean {
  return a.replace(/\s/g, '') === b.replace(/\s/g, '');
}

/**
 * 공고 목록에 보낼 검색어. 검색은 부분 일치라 `남양유업` 으로 찾으면 `남양유업(주)천안신공장` 도 온다 —
 * 다른 이름을 포함하는 이름은 따로 찾지 않는다.
 */
function searchKeywords(companyNames: string[]): string[] {
  const keys = companyNames.map((name) => name.replace(/\s/g, ''));
  return companyNames.filter(
    (_, index) =>
      !keys.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          keys[index]!.includes(other) &&
          (other !== keys[index] || otherIndex < index),
      ),
  );
}

function uniqueJobs(jobs: JobSummary[]): JobSummary[] {
  return jobs.filter((job, index) => jobs.findIndex((other) => other.id === job.id) === index);
}

async function fetchJobsByKeyword(
  keyword: string,
  companyNames: string[],
  recruitmentStatus: ListPublicJobsRecruitmentStatus,
  page: number,
): Promise<{ jobs: JobSummary[]; totalPages: number }> {
  const body = (await listPublicJobs(
    { keyword, size: JOB_PAGE_SIZE, page, recruitmentStatus },
    JOB_CACHE,
  )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;
  return {
    jobs: (body.data?.items ?? []).filter((job) =>
      companyNames.some((name) => sameName(job.companyName, name)),
    ),
    totalPages: body.data?.pageInfo?.totalPages ?? 1,
  };
}

export interface CompanyJobsResult {
  jobs: JobSummary[];
  /** 검색 결과가 한 쪽을 넘어 이 회사 공고가 더 있을 수 있다. */
  hasMore: boolean;
}

/**
 * 이 회사의 모집 중인 공고. 공고 목록에는 회사로 거르는 조건이 없어 이름으로 검색한 뒤 회사명이 같은 것만 남긴다 —
 * 검색은 제목도 보므로 `토스` 로 찾으면 다른 회사의 공고도 섞여 온다. 목록 호출이라 조회 수는 오르지 않는다.
 * 공고에 적힌 회사명이 기업관 이름과 다른 회사가 있어 회사명을 여러 개 받는다(`jobCompanyNamesOf`). 이름마다 찾아 합친다.
 * 받지 못하면 공고가 없는 것으로 그린다. 기업관 프로토타입(`company-hall-prototype`)의 `getJobs` 와 같은 방식이다.
 */
export async function fetchCompanyJobs(companyNames: string[]): Promise<CompanyJobsResult> {
  try {
    const results = await Promise.all(
      searchKeywords(companyNames).map((keyword) =>
        fetchJobsByKeyword(keyword, companyNames, ListPublicJobsRecruitmentStatus.RECRUITING, 1),
      ),
    );
    const jobs = uniqueJobs(results.flatMap((result) => result.jobs));
    return {
      jobs,
      hasMore: jobs.length > 0 && results.some((result) => result.totalPages > 1),
    };
  } catch {
    return { jobs: [], hasMore: false };
  }
}

async function fetchClosedJobsByKeyword(
  keyword: string,
  companyNames: string[],
): Promise<JobSummary[]> {
  const out: JobSummary[] = [];
  try {
    for (let page = 1; page <= CLOSED_MAX_PAGES; page += 1) {
      const { jobs, totalPages } = await fetchJobsByKeyword(
        keyword,
        companyNames,
        ListPublicJobsRecruitmentStatus.CLOSED,
        page,
      );
      out.push(...jobs);
      if (page >= totalPages) {
        break;
      }
    }
  } catch {
    return out;
  }
  return out;
}

/**
 * 이 회사의 마감된 공고. 채용 경향 집계에만 쓰고 검색어마다 최대 다섯 쪽(500건)까지 읽는다. 받지 못한 쪽부터는 버린다.
 */
export async function fetchCompanyClosedJobs(companyNames: string[]): Promise<JobSummary[]> {
  const results = await Promise.all(
    searchKeywords(companyNames).map((keyword) => fetchClosedJobsByKeyword(keyword, companyNames)),
  );
  return uniqueJobs(results.flat());
}
