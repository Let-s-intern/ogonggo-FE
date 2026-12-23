import {
  httpClient,
  listPublicJobs,
  type PageInfo,
  type SuccessResponsePageResponseUserJobSummaryResponse,
} from '@ogonggo/api';
import type {
  ListPublicJobsParamsWithCompany,
  UserBootcampDetailWithCompanyResponse,
  UserBootcampSummaryWithCompanyResponse,
  UserCompanyJobStatsResponse,
  UserJobCompanyResponse,
  UserJobDetailWithCompanyResponse,
  UserJobSummaryWithCompanyResponse,
} from '@ogonggo/api/src/mocks/companies';

/*
 * 기업관 회사와 공고를 백엔드가 잇는 API(명세 `.claude/tasks/todo/api-spec-company-job-link.md` 5장)의 호출.
 *
 * 백엔드 배포 전이라 MSW 목(`@ogonggo/api/src/mocks/companies`)에만 있고, 타입도 그 목 파일의 코드젠 전 타입을 쓴다.
 * 백엔드 배포·코드젠 뒤 생성 타입과 생성 함수로 옮긴다. 화면은 아직 이 파일을 부르지 않는다 — 지금 화면은
 * `./companyHall.ts` 의 이름 검색 방식을 쓴다.
 *
 * 받지 못하면 그대로 던진다. 화면에 붙일 때 부르는 쪽이 빈 값으로 바꿀지 정한다.
 */

/** U1. 공고 목록 항목. 연결된 기업관 회사가 없으면 `companyId` 가 없다. */
export type JobSummaryWithCompany = UserJobSummaryWithCompanyResponse;
/** U1·U3. 공고 상세. `company` 는 연결된 회사의 요약이다. */
export type JobDetailWithCompany = UserJobDetailWithCompanyResponse;
/** U3. 공고 상세의 회사 요약. */
export type JobCompany = UserJobCompanyResponse;
/** U1. 부트캠프 목록 항목·상세. */
export type BootcampSummaryWithCompany = UserBootcampSummaryWithCompanyResponse;
export type BootcampDetailWithCompany = UserBootcampDetailWithCompanyResponse;
/** U5. 채용 경향 집계. 라벨은 없고 코드만 있다. */
export type CompanyJobStatsResponse = UserCompanyJobStatsResponse;

export interface CompanyJobsPage {
  jobs: JobSummaryWithCompany[];
  pageInfo?: PageInfo;
}

/**
 * U2. 이 기업관 회사에 연결된 공고 목록. `recruitmentStatus`·`sort`·`page`·`size` 등 다른 조건과 함께 보낸다. 목록 호출이라
 * 조회 수는 오르지 않는다. 없는 회사 id 는 빈 목록이다.
 *
 * 생성 함수 `listPublicJobs` 는 받은 파라미터를 전부 쿼리로 펼치므로 `companyId` 를 더 실어 보낸다. 서버는 연결이 없는
 * 공고의 `companyId` 를 null 로 주는데 타입은 `?: number` 라 여기서 `undefined` 로 바꾼다.
 */
export async function fetchJobsOfCompany(
  params: ListPublicJobsParamsWithCompany & { companyId: number },
  init?: RequestInit,
): Promise<CompanyJobsPage> {
  const body = (await listPublicJobs(
    params,
    init,
  )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;
  const items = (body.data?.items ?? []) as JobSummaryWithCompany[];
  return {
    jobs: items.map((job) => ({ ...job, companyId: job.companyId ?? undefined })),
    pageInfo: body.data?.pageInfo,
  };
}

/** U5. 회사 채용 경향 집계. 셀 공고가 없으면 서버가 `avgPeriodDays` 를 null 로 주어 `undefined` 로 바꾼다. */
export async function fetchCompanyJobStats(
  companyId: number,
  init?: RequestInit,
): Promise<CompanyJobStatsResponse | undefined> {
  const body = await httpClient<{
    status: number;
    message: string;
    data?: CompanyJobStatsResponse;
  }>(`/api/v1/companies/${companyId}/job-stats`, { ...init, method: 'GET' });
  return body.data && { ...body.data, avgPeriodDays: body.data.avgPeriodDays ?? undefined };
}
