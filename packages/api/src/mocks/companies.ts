import { http, HttpResponse, type HttpHandler } from 'msw';
import { serverNull } from './admin/paging';
import { recruitmentStatusOf, registeredAtFor } from './fixtures/admin-content';
import {
  COMPANY_FIXTURES,
  COMPANY_JOB_NAMES,
  buildCompanyNameIndex,
  companyIdOfJob,
  companyIdOfName,
  normalizeCompanyName,
} from './fixtures/company';
import { JOB_FIXTURES, type JobFixture } from './fixtures/job';
import type { ErrorResponse } from '../generated/user/models/errorResponse';
import type { ListPublicJobsParams } from '../generated/user/models/listPublicJobsParams';
import type { PageInfo } from '../generated/user/models/pageInfo';
import type { UserBootcampDetailResponse } from '../generated/user/models/userBootcampDetailResponse';
import type { UserBootcampSummaryResponse } from '../generated/user/models/userBootcampSummaryResponse';
import type { UserCompanyDetailResponse } from '../generated/user/models/userCompanyDetailResponse';
import type { UserCompanySummaryResponse } from '../generated/user/models/userCompanySummaryResponse';
import type { UserJobDetailResponse } from '../generated/user/models/userJobDetailResponse';
import type { UserJobSummaryResponse } from '../generated/user/models/userJobSummaryResponse';

/*
 * 기업관 회사와 공고 연결 API(명세 `.claude/tasks/todo/api-spec-company-job-link.md` 5장)의 목과 코드젠 전 타입.
 *
 * 백엔드가 아직 배포하지 않은 API 라 생성 타입에 없는 칸을 여기서 내보낸다. 앱은
 * `@ogonggo/api/src/mocks/companies` 에서 가져다 쓴다. 백엔드 배포·코드젠 뒤 생성 타입으로 옮기고 이 타입을 지운다.
 *
 * 화면은 아직 이 API 를 부르지 않는다. 운영(목 꺼짐)에서는 아무것도 바뀌지 않는다.
 */

/** U1. 공고·부트캠프 응답에 더해지는 칸. 연결된 기업관 회사가 없으면 null 이다. */
export interface UserCompanyLinkResponse {
  companyId?: number;
}

/** U2. `GET /api/v1/jobs` 에 더해지는 조건. 다른 조건과 함께 쓴다. 없는 회사 id 는 빈 목록이다. */
export type ListPublicJobsParamsWithCompany = ListPublicJobsParams & { companyId?: number };

/** U3. 공고 상세의 회사 요약. 필드 이름과 뜻은 `UserCompanyDetailResponse` 와 같다. */
export type UserJobCompanyResponse = Pick<
  UserCompanyDetailResponse,
  | 'companyId'
  | 'name'
  | 'size'
  | 'industry'
  | 'employeeCount'
  | 'establishedDate'
  | 'avgSalary'
  | 'latestFinance'
>;

/** U1. 공고 목록 항목(`GET /api/v1/jobs`, `/jobs/today` 등). */
export type UserJobSummaryWithCompanyResponse = UserJobSummaryResponse & UserCompanyLinkResponse;

/** U1·U3. 공고 상세(`GET /api/v1/jobs/{jobId}`). `company` 는 연결된 회사가 없으면 null 이다. */
export type UserJobDetailWithCompanyResponse = UserJobDetailResponse &
  UserCompanyLinkResponse & { company?: UserJobCompanyResponse };

/** U1. 부트캠프 목록 항목(`GET /api/v1/bootcamps`). */
export type UserBootcampSummaryWithCompanyResponse = UserBootcampSummaryResponse &
  UserCompanyLinkResponse;

/** U1. 부트캠프 상세(`GET /api/v1/bootcamps/{bootcampId}`). */
export type UserBootcampDetailWithCompanyResponse = UserBootcampDetailResponse &
  UserCompanyLinkResponse;

/** U1. 공고의 기업관 회사 id(제목 `[...]` 먼저, 다음 회사명). 연결되지 않으면 서버처럼 null 을 싣는다. */
export const jobCompanyIdOf = (job: {
  id: number;
  companyName: string;
  title: string;
}): number | undefined => serverNull(companyIdOfJob(buildCompanyNameIndex(), job));

/** U1. 부트캠프의 기업관 회사 id. 운영 회사명만 본다. 연결되지 않으면 null 이다. */
export const bootcampCompanyIdOf = (companyName: string): number | undefined =>
  serverNull(companyIdOfName(buildCompanyNameIndex(), companyName));

/** U3. 공고 상세의 `company`. 회사가 없으면 null 이다. */
export const jobCompanyOf = (companyId: number | undefined): UserJobCompanyResponse | undefined => {
  const company = COMPANY_FIXTURES.find((fixture) => fixture.companyId === companyId);
  return serverNull(
    company && {
      companyId: company.companyId,
      name: company.name,
      size: company.size,
      industry: company.industry,
      employeeCount: company.employeeCount,
      establishedDate: company.establishedDate,
      avgSalary: company.avgSalary,
      latestFinance: company.latestFinance,
    },
  );
};

/** U4 `latestJob`. 이 회사에 연결된 모집 중 공고 가운데 가장 최근에 등록된 것. */
export interface UserCompanyLatestJobResponse {
  id: number;
  title: string;
  coverImageUrl?: string;
  logoUrl?: string;
  registeredAt: string;
}

/** U4. `GET /api/v1/companies` 목록 항목에 더해지는 칸. */
export type UserCompanySummaryWithJobsResponse = UserCompanySummaryResponse & {
  recruitingJobCount: number;
  /** 모집 중 공고가 없으면 null */
  latestJob?: UserCompanyLatestJobResponse;
};

/** U5 분포 한 칸. `pct` 는 값이 있는 공고 가운데 비율(0~100)이고 `count` 내림차순이다. */
export interface UserCompanyJobShareResponse {
  code: string;
  count: number;
  pct: number;
}

/** U5 월별 등록 수. `month` 는 `2026-12` 모양이다. */
export interface UserCompanyJobMonthlyResponse {
  month: string;
  total: number;
  intern: number;
}

/** U5. `GET /api/v1/companies/{companyId}/job-stats` 응답. */
export interface UserCompanyJobStatsResponse {
  total: number;
  recruiting: number;
  closed: number;
  /** 상시채용 비율(0~100) */
  alwaysOpenPct: number;
  /** 기간 채용 공고의 평균 모집 기간(일). 0일 이상 400일 미만만 센다. 셀 공고가 없으면 null */
  avgPeriodDays?: number;
  employment: UserCompanyJobShareResponse[];
  experience: UserCompanyJobShareResponse[];
  field: UserCompanyJobShareResponse[];
  role: UserCompanyJobShareResponse[];
  monthly: UserCompanyJobMonthlyResponse[];
}

const DEFAULT_PAGE = 1;
const DEFAULT_COMPANY_SIZE = 20;

/** 픽스처 등록 시각을 백엔드 모양(오프셋 없는 KST date-time)으로. `./handlers.ts` 의 같은 이름 함수와 같다. */
const kstRegisteredAt = (id: number): string =>
  new Date(Date.parse(registeredAtFor(id)) + 9 * 60 * 60 * 1000).toISOString().slice(0, 19);

const isRecruiting = (job: JobFixture): boolean =>
  recruitmentStatusOf({
    closedAt: job.closedAt,
    recruitmentEndAt: job.recruitmentEndAt,
    alwaysOpen: job.recruitmentType === 'ALWAYS_OPEN',
  }) === 'RECRUITING';

/** 이 회사에 연결된 목 공고. 별칭 저장소가 바뀔 수 있어 부를 때마다 사전을 다시 만든다. */
const jobsOfCompany = (companyId: number): JobFixture[] => {
  const index = buildCompanyNameIndex();
  return JOB_FIXTURES.filter((job) => companyIdOfJob(index, job) === companyId);
};

const toLatestJob = (job: JobFixture): UserCompanyLatestJobResponse => ({
  id: job.id,
  title: job.title,
  coverImageUrl: job.coverImageUrl,
  logoUrl: job.logoUrl,
  registeredAt: kstRegisteredAt(job.id),
});

/**
 * U4. 기업관 목록. `keyword` 는 이름·법인명·별칭을 정규화한 값에서 부분 일치로 찾는다(명세 5장 공통). 목에서는
 * `SK telecom` 으로 SK텔레콤이 나온다. 순서는 회사 id 오름차순이다.
 */
const listCompaniesHandler = http.get('*/api/v1/companies', ({ request }) => {
  const url = new URL(request.url);
  const page = Number(url.searchParams.get('page') ?? DEFAULT_PAGE);
  const size = Number(url.searchParams.get('size') ?? DEFAULT_COMPANY_SIZE);
  const keyword = normalizeCompanyName(url.searchParams.get('keyword') ?? '');

  const matched = COMPANY_FIXTURES.filter((company) => {
    if (!keyword) {
      return true;
    }
    const names = [
      company.name,
      company.legalName ?? '',
      ...COMPANY_JOB_NAMES.filter((alias) => alias.companyId === company.companyId).map(
        (alias) => alias.name,
      ),
    ];
    return names.some((name) => normalizeCompanyName(name).includes(keyword));
  }).sort((a, b) => a.companyId - b.companyId);

  const start = (page - 1) * size;
  const items: UserCompanySummaryWithJobsResponse[] = matched
    .slice(start, start + size)
    .map((company) => {
      const recruiting = jobsOfCompany(company.companyId).filter(isRecruiting);
      const latest = [...recruiting].sort(
        (a, b) => Date.parse(registeredAtFor(b.id)) - Date.parse(registeredAtFor(a.id)),
      )[0];
      return {
        companyId: company.companyId,
        name: company.name,
        legalName: company.legalName,
        size: company.size,
        recruitingJobCount: recruiting.length,
        latestJob: serverNull(latest ? toLatestJob(latest) : undefined),
      };
    });

  const pageInfo: PageInfo = {
    pageNum: page,
    pageSize: size,
    totalElements: matched.length,
    totalPages: Math.ceil(matched.length / size),
  };

  return HttpResponse.json(
    { status: 200, message: '요청이 성공했습니다.', data: { items, pageInfo } },
    { status: 200 },
  );
});

/** 분포. 값이 없는 공고는 빼고 센다. 웹의 `buildCompanyJobStats`(`apps/web/src/entities/company/model/jobStats.ts`)와 같다. */
const distribution = (
  jobs: JobFixture[],
  pick: (job: JobFixture) => string | undefined,
): UserCompanyJobShareResponse[] => {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const code = pick(job);
    if (code) {
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count, pct: (count / total) * 100 }))
    .sort((a, b) => b.count - a.count);
};

/**
 * U5. 회사 채용 경향 집계. 이 회사에 연결된 목 공고(모집 중 + 마감)로 센다. 모집 상태는 어드민 목과 같은
 * `recruitmentStatusOf` 로 정한다. 목 공고에는 직군·직무가 거의 없어 `field`·`role` 은 대개 비어 있다.
 * 없는 회사는 404 다.
 */
const getCompanyJobStatsHandler = http.get(
  '*/api/v1/companies/:companyId/job-stats',
  ({ params }) => {
    const companyId = Number(params.companyId);
    if (!COMPANY_FIXTURES.some((company) => company.companyId === companyId)) {
      const body: ErrorResponse = {
        status: 404,
        code: 'COMPANY_NOT_FOUND',
        message: `기업을 찾을 수 없습니다: ${String(params.companyId)}`,
      };
      return HttpResponse.json(body, { status: 404 });
    }

    const jobs = jobsOfCompany(companyId);
    const recruiting = jobs.filter(isRecruiting).length;
    const alwaysOpen = jobs.filter((job) => job.recruitmentType === 'ALWAYS_OPEN').length;
    const periods = jobs
      .filter(
        (job) => job.recruitmentType === 'PERIOD' && job.recruitmentStartAt && job.recruitmentEndAt,
      )
      .map(
        (job) =>
          (Date.parse(job.recruitmentEndAt!) - Date.parse(job.recruitmentStartAt!)) / 86_400_000,
      )
      .filter((days) => days >= 0 && days < 400);

    // 오늘이 속한 달부터 거꾸로 12개월. 등록일(`registeredAt`, KST) 기준이다.
    const now = new Date();
    const monthly = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const inMonth = jobs.filter((job) => kstRegisteredAt(job.id).startsWith(month));
      return {
        month,
        total: inMonth.length,
        intern: inMonth.filter((job) => job.employmentType === 'INTERN').length,
      };
    });

    const data: UserCompanyJobStatsResponse = {
      total: jobs.length,
      recruiting,
      closed: jobs.length - recruiting,
      alwaysOpenPct: jobs.length ? (alwaysOpen / jobs.length) * 100 : 0,
      avgPeriodDays: serverNull(
        periods.length ? periods.reduce((sum, days) => sum + days, 0) / periods.length : undefined,
      ),
      employment: distribution(jobs, (job) => job.employmentType),
      experience: distribution(jobs, (job) => job.experienceType),
      field: distribution(jobs, (job) => job.jobField),
      role: distribution(jobs, (job) => job.jobRole),
      monthly,
    };

    return HttpResponse.json(
      { status: 200, message: '요청이 성공했습니다.', data },
      { status: 200 },
    );
  },
);

export const companyHandlers: HttpHandler[] = [listCompaniesHandler, getCompanyJobStatsHandler];
