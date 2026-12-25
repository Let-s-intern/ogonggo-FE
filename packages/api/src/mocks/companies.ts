import { http, HttpResponse, type HttpHandler } from 'msw';
import { serverNull } from './admin/paging';
import { recruitmentStatusOf, registeredAtFor } from './fixtures/admin-content';
import {
  COMPANY_FIXTURES,
  COMPANY_JOB_NAMES,
  buildCompanyNameIndex,
  companyIdOfJob,
  normalizeCompanyName,
} from './fixtures/company';
import { JOB_FIXTURES, type JobFixture } from './fixtures/job';
import type { PageInfo } from '../generated/user/models/pageInfo';
import type { UserCompanyLatestJobResponse } from '../generated/user/models/userCompanyLatestJobResponse';
import type { UserCompanySummaryResponse } from '../generated/user/models/userCompanySummaryResponse';
import type { UserJobCompanyResponse } from '../generated/user/models/userJobCompanyResponse';

/*
 * 기업관 회사와 공고를 잇는 사용자 API 의 목. 타입은 코드젠으로 생성한 것을 쓴다.
 * 부트캠프와 채용 경향(`job-stats`)은 서버에 아직 없어 목도 두지 않는다.
 */

/** 공고의 기업관 회사 id(제목 `[...]` 먼저, 다음 회사명). 연결되지 않으면 서버처럼 null 을 싣는다. */
export const jobCompanyIdOf = (job: {
  id: number;
  companyName: string;
  title: string;
}): number | undefined => serverNull(companyIdOfJob(buildCompanyNameIndex(), job));

/** 공고 상세의 `company`. 회사가 없으면 null 이다. */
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
  const items: UserCompanySummaryResponse[] = matched.slice(start, start + size).map((company) => {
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

export const companyHandlers: HttpHandler[] = [listCompaniesHandler];
