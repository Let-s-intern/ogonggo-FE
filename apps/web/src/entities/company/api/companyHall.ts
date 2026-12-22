import { notFound } from 'next/navigation';
import {
  getPublicCompany,
  getPublicCompanyHeadcount,
  getPublicCompanyStructure,
  listPublicCompanies,
  listPublicCompanyFinances,
  listPublicCompanyProducts,
  listPublicFeatureFlags,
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
  type SuccessResponseUserFeatureFlagListResponse,
  type UserCompanyDetailResponse,
  type UserCompanyFinanceResponse,
  type UserCompanyHeadcountResponse,
  type UserCompanyProductResponse,
  type UserCompanyStructureResponse,
} from '@ogonggo/api';
import type { JobSummary } from '@/entities/job/model/types';
import { COMPANY_HALL_FLAG } from '../model/flag';

/**
 * 기업관 화면을 서버에서 막는다. 플래그가 꺼져 있거나 읽지 못하면 404 다.
 *
 * 헤더와 모바일 메뉴에는 기업관 항목을 두지 않는다(사용자 결정, 2026-12-22). 목록(`/companies`)은 내부 확인용으로
 * 주소로만 열고, 상세도 지금은 주소로만 들어온다.
 *
 * 생성 함수는 봉투를 감싸 돌려준다고 선언하지만 `httpClient` 는 본문을 그대로 준다(`useFeatureFlag.ts` 와 같은 사정).
 */
export async function requireCompanyHall(): Promise<void> {
  let enabled = false;
  try {
    const body =
      (await listPublicFeatureFlags()) as unknown as SuccessResponseUserFeatureFlagListResponse;
    enabled = body.data?.items?.find((flag) => flag.key === COMPANY_HALL_FLAG)?.enabled === true;
  } catch {
    enabled = false;
  }
  if (!enabled) {
    notFound();
  }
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
  return body.data;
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
  return body.data;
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
    headcount: headcount.status === 'fulfilled' ? headcount.value.data : undefined,
    finances: finances.status === 'fulfilled' ? (finances.value.data?.items ?? []) : [],
    structure: structure.status === 'fulfilled' ? structure.value.data : undefined,
    products: products.status === 'fulfilled' ? (products.value.data?.items ?? []) : [],
  };
}

const JOB_PAGE_SIZE = 100;
const CLOSED_MAX_PAGES = 5;
/** 회사별 공고 조회는 화면 하나에 여러 번 나간다(목록은 카드 수만큼). 10분 동안 같은 응답을 다시 쓴다. */
const JOB_CACHE: RequestInit = { next: { revalidate: 600 } };

/** 공백만 다른 회사명은 같은 회사로 본다(`현대 자동차` 와 `현대자동차`). */
function sameName(a: string, b: string): boolean {
  return a.replace(/\s/g, '') === b.replace(/\s/g, '');
}

async function fetchJobsByName(
  companyName: string,
  recruitmentStatus: ListPublicJobsRecruitmentStatus,
  page: number,
): Promise<{ jobs: JobSummary[]; totalPages: number }> {
  const body = (await listPublicJobs(
    { keyword: companyName, size: JOB_PAGE_SIZE, page, recruitmentStatus },
    JOB_CACHE,
  )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;
  return {
    jobs: (body.data?.items ?? []).filter((job) => sameName(job.companyName, companyName)),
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
 * 받지 못하면 공고가 없는 것으로 그린다. 기업관 프로토타입(`company-hall-prototype`)의 `getJobs` 와 같은 방식이다.
 */
export async function fetchCompanyJobs(companyName: string): Promise<CompanyJobsResult> {
  try {
    const { jobs, totalPages } = await fetchJobsByName(
      companyName,
      ListPublicJobsRecruitmentStatus.RECRUITING,
      1,
    );
    return { jobs, hasMore: jobs.length > 0 && totalPages > 1 };
  } catch {
    return { jobs: [], hasMore: false };
  }
}

/** 이 회사의 마감된 공고. 채용 경향 집계에만 쓰고 최대 다섯 쪽(500건)까지 읽는다. 받지 못한 쪽부터는 버린다. */
export async function fetchCompanyClosedJobs(companyName: string): Promise<JobSummary[]> {
  const out: JobSummary[] = [];
  try {
    for (let page = 1; page <= CLOSED_MAX_PAGES; page += 1) {
      const { jobs, totalPages } = await fetchJobsByName(
        companyName,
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
