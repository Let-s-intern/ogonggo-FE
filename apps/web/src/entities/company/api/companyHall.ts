import { cache } from 'react';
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
  type PageInfo,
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
import { buildCompanyNameIndex, type CompanyNameIndex } from '../model/companyNameIndex';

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

/**
 * 404 는 `httpClient` 가 `... failed: 404` 로 던진다. 공고 상세(`fetchJobDetail`)와 같은 규칙으로 `notFound()` 로 바꾼다.
 * 주소의 회사 번호가 자연수가 아니면(`/companies/abc` → `NaN`) 조회하지 않고 404 다 — 서버는 그 조회에 400 을 줘
 * 그대로 보내면 없는 회사가 아니라 오류 화면이 된다(2026-12-26 운영 실측).
 */
export async function fetchCompany(companyId: number): Promise<UserCompanyDetailResponse> {
  if (!Number.isInteger(companyId) || companyId < 1) {
    notFound();
  }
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

/**
 * 공고 상세 헤더의 기업 정보 줄이 쓰는 조회. 받지 못하면(404 포함) `undefined` 를 준다 — 기업관 오류로 공고 상세가 404 나
 * 오류 화면이 되면 안 된다. 공고 상세마다 나가는 조회라 공고 조회와 같은 6시간 캐시를 쓴다.
 */
export async function fetchCompanyIfAvailable(
  companyId: number,
): Promise<UserCompanyDetailResponse | undefined> {
  try {
    const body = (await getPublicCompany(
      companyId,
      JOB_CACHE,
    )) as unknown as SuccessResponseUserCompanyDetailResponse;
    return body.data ? dropNulls(body.data) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 공고 상세의 `기업 정보` 탭이 쓰는 인원 추이 조회. `fetchCompanyExtras` 는 네 가지를 다 받으므로 그 탭은 이것만 부른다.
 * 공고 상세마다 나가는 조회라 6시간 캐시를 쓰고, 받지 못하면 `undefined` 다(그래프만 빠진다).
 */
export async function fetchCompanyHeadcount(
  companyId: number,
): Promise<UserCompanyHeadcountResponse | undefined> {
  try {
    const body = (await getPublicCompanyHeadcount(
      companyId,
      JOB_CACHE,
    )) as unknown as SuccessResponseUserCompanyHeadcountResponse;
    return dropNulls(body).data;
  } catch {
    return undefined;
  }
}

/** 재무 정보(연도별, 연결·별도). 6시간 캐시. 받지 못하면 빈 배열이다 — 공고 상세 `기업 정보` 탭의 매출 그래프용. */
export async function fetchCompanyFinances(
  companyId: number,
): Promise<UserCompanyFinanceResponse[]> {
  try {
    const body = (await listPublicCompanyFinances(
      companyId,
      JOB_CACHE,
    )) as unknown as SuccessResponseUserCompanyFinanceListResponse;
    return dropNulls(body).data?.items ?? [];
  } catch {
    return [];
  }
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
 * 회사별 공고 조회는 6시간 동안 같은 응답을 다시 쓴다(사용자 결정, 2026-12-22).
 * 그 사이 새로 올라오거나 마감된 공고는 채용 중인 공고 카드와 건수에 최대 6시간 늦게 반영된다.
 */
const JOB_CACHE: RequestInit = { next: { revalidate: 6 * 60 * 60 } };

const INDEX_PAGE_SIZE = 100;

async function fetchCompanyIndexPage(page: number) {
  const body = (await listPublicCompanies(
    { page, size: INDEX_PAGE_SIZE },
    JOB_CACHE,
  )) as unknown as SuccessResponsePageResponseUserCompanySummaryResponse;
  return dropNulls(body).data;
}

/**
 * 부트캠프 운영사가 어느 기업관 회사인지 찾는 이름 사전(`buildCompanyNameIndex`). 기업관 회사 목록을 끝 쪽까지 받아 만든다
 * (350곳, 100건씩 4쪽). 공고 조회와 같은 6시간 캐시를 쓰고, 한 요청 안에서는 `cache` 로 한 번만 받는다.
 * 한 쪽이라도 받지 못하면 빈 사전이다. 그때는 기업관 링크가 안 그려질 뿐 화면은 열린다.
 * 채용공고는 이 사전을 쓰지 않는다 — 서버가 이어 준 `companyId` 를 읽는다.
 */
export const fetchCompanyNameIndex = cache(async (): Promise<CompanyNameIndex> => {
  try {
    const first = await fetchCompanyIndexPage(1);
    const totalPages = first?.pageInfo?.totalPages ?? 1;
    const rest = await Promise.all(
      Array.from({ length: Math.max(totalPages - 1, 0) }, (_, index) =>
        fetchCompanyIndexPage(index + 2),
      ),
    );
    return buildCompanyNameIndex([first, ...rest].flatMap((data) => data?.items ?? []));
  } catch {
    return new Map();
  }
});

async function fetchJobsPage(
  companyId: number,
  recruitmentStatus: ListPublicJobsRecruitmentStatus,
  page: number,
): Promise<{ jobs: JobSummary[]; totalPages: number }> {
  const body = (await listPublicJobs(
    { companyId, size: JOB_PAGE_SIZE, page, recruitmentStatus },
    JOB_CACHE,
  )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;
  return {
    jobs: dropNulls(body).data?.items ?? [],
    totalPages: body.data?.pageInfo?.totalPages ?? 1,
  };
}

export interface CompanyJobsResult {
  jobs: JobSummary[];
  /** 모집 중 공고가 한 쪽(100건)을 넘어 더 있다. */
  hasMore: boolean;
}

/**
 * 이 회사의 모집 중인 공고. 서버가 공고를 기업관 회사에 이어 두어(`jobs.company_id`) 공고 목록의 `companyId` 조건으로 받는다.
 * 목록 호출이라 조회 수는 오르지 않는다. 받지 못하면 공고가 없는 것으로 그린다.
 */
export async function fetchCompanyJobs(companyId: number): Promise<CompanyJobsResult> {
  try {
    const { jobs, totalPages } = await fetchJobsPage(
      companyId,
      ListPublicJobsRecruitmentStatus.RECRUITING,
      1,
    );
    return { jobs, hasMore: totalPages > 1 };
  } catch {
    return { jobs: [], hasMore: false };
  }
}

export interface CompanyJobPage {
  jobs: JobSummary[];
  pageInfo: PageInfo;
}

/**
 * 이 회사의 모집 중인 공고 한 쪽. 회사별 공고 목록 화면(`/companies/{id}/jobs`)이 쓴다. 기업 상세의 카드와 같은 조건
 * (`companyId`, 모집 중)이라 건수가 서로 맞는다. 받지 못하면 빈 쪽이다.
 */
export async function fetchCompanyJobPage(
  companyId: number,
  page: number,
  size: number,
): Promise<CompanyJobPage> {
  const empty = { pageNum: page, pageSize: size, totalElements: 0, totalPages: 0 };
  try {
    const body = (await listPublicJobs(
      { companyId, size, page, recruitmentStatus: ListPublicJobsRecruitmentStatus.RECRUITING },
      JOB_CACHE,
    )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;
    const data = dropNulls(body).data;
    return { jobs: data?.items ?? [], pageInfo: data?.pageInfo ?? empty };
  } catch {
    return { jobs: [], pageInfo: empty };
  }
}

/**
 * 이 회사의 마감된 공고. 채용 경향 집계에만 쓰고 최대 다섯 쪽(500건)까지 읽는다. 받지 못한 쪽부터는 버린다.
 */
export async function fetchCompanyClosedJobs(companyId: number): Promise<JobSummary[]> {
  const out: JobSummary[] = [];
  try {
    for (let page = 1; page <= CLOSED_MAX_PAGES; page += 1) {
      const { jobs, totalPages } = await fetchJobsPage(
        companyId,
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
