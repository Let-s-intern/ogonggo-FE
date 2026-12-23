import Link from 'next/link';
import { Suspense } from 'react';
import type { UserCompanySummaryResponse } from '@ogonggo/api';
import { Badge, SearchInput } from '@ogonggo/ui';
import { fetchCompanyJobs, fetchCompanyPage } from '@/entities/company/api/companyHall';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';
import { jobCompanyNamesOf } from '@/entities/company/model/jobCompanyNames';
import type { JobSummary } from '@/entities/job/model/types';
import { JobThumbnail } from '@/entities/job/ui/JobThumbnail';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';

const PAGE_SIZE = 24;

export interface CompanyListQuery {
  page: number;
  q?: string;
}

/** 주소의 `page`·`q` 를 읽는다. 숫자가 아니거나 1보다 작은 쪽은 1쪽이고, 빈 검색어는 없는 것으로 본다. */
export function parseCompanyListQuery(params: { page?: string; q?: string }): CompanyListQuery {
  const page = Number(params.page);
  const q = params.q?.trim();
  return { page: Number.isInteger(page) && page > 0 ? page : 1, q: q ? q : undefined };
}

export function buildCompanyListHref({ page, q }: CompanyListQuery): string {
  const search = new URLSearchParams();
  if (q) {
    search.set('q', q);
  }
  if (page > 1) {
    search.set('page', String(page));
  }
  const query = search.toString();
  return query ? `/companies?${query}` : '/companies';
}

/**
 * 목록 카드 한 장. `jobs` 없이 그리면 공고를 기다리는 동안의 모습이다 — 회사 이름·법인명·규모는 바로 보이고
 * 썸네일은 기본 로고, 건수 배지와 최근 공고 줄은 자리만 잡아 둔다(채워질 때 카드 높이가 변하지 않는다).
 */
function CompanyCard({
  company,
  jobs,
}: {
  company: UserCompanySummaryResponse;
  jobs?: JobSummary[];
}) {
  const latest = jobs?.[0];
  return (
    <Link href={`/companies/${company.companyId}`} className="group flex flex-col gap-2">
      <JobThumbnail
        companyName={company.name}
        coverImageUrl={jobs?.find((job) => job.coverImageUrl)?.coverImageUrl}
        logoUrl={jobs?.find((job) => job.logoUrl)?.logoUrl}
      />
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="truncate text-sm font-bold text-gray-600">
          {company.legalName ?? company.name}
        </span>
        <span className="flex shrink-0 gap-1">
          {company.size ? (
            <Badge className="px-2 py-0.5 text-xs font-bold">
              {COMPANY_SIZE_LABEL[company.size]}
            </Badge>
          ) : null}
          {jobs ? (
            <Badge
              tone={jobs.length > 0 ? 'main' : 'neutral'}
              className="px-2 py-0.5 text-xs font-bold"
            >
              {jobs.length > 0 ? `채용 중 ${jobs.length}` : '공고 없음'}
            </Badge>
          ) : null}
        </span>
      </div>
      <p className="line-clamp-2 text-base font-bold break-keep text-gray-900 transition-colors group-hover:text-blue-500">
        {company.name}
      </p>
      <p className="h-4 truncate text-xs text-gray-400">
        {jobs ? (latest ? `최근 공고 · ${latest.title}` : '오공고 공고 없음') : null}
      </p>
    </Link>
  );
}

async function CompanyCardWithJobs({ company }: { company: UserCompanySummaryResponse }) {
  const { jobs } = await fetchCompanyJobs(company.companyId, jobCompanyNamesOf(company));
  return <CompanyCard company={company} jobs={jobs} />;
}

/**
 * 기업관 회사 목록. 내부 확인용이고 카드 구성은 기업관 프로토타입(`company-hall-prototype/app/page.tsx`)의 목록을 따른다:
 * 8:5 썸네일, 법인명과 배지(규모, 채용 중 건수), 회사 이름, 최근 공고 한 줄.
 *
 * 썸네일·로고·채용 중 건수는 목록 응답에 없어 카드마다 공고 목록을 회사 이름으로 찾아 채운다(`fetchCompanyJobs`,
 * 6시간 캐시). 그 조회는 카드마다 `Suspense` 로 따로 기다린다 — 목록은 회사 이름으로 먼저 뜨고 카드가 하나씩 채워진다.
 * 한꺼번에 기다리면 캐시가 식었을 때 24건 중 가장 느린 조회만큼 목록 전체가 늦는다. 프로토타입의 `채용 많은 순` 정렬은 두지 않았다 — 목록이 서버에서 쪽으로 나뉘어 와 전체를 줄 세울 수 없다.
 * 검색은 자바스크립트 없이도 되도록 `GET` 폼으로 보낸다.
 */
export async function CompanyList({ page, q }: CompanyListQuery) {
  const data = await fetchCompanyPage(page, q, PAGE_SIZE);
  const items = data?.items ?? [];

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <form action="/companies" role="search" className="w-full md:max-w-sm">
          <SearchInput
            name="q"
            defaultValue={q}
            placeholder="기업 이름으로 검색"
            aria-label="기업 이름 검색"
            className="h-11"
          />
        </form>
        <p className="text-sm text-gray-500">
          전체{' '}
          <b className="text-gray-900">
            {(data?.pageInfo?.totalElements ?? 0).toLocaleString('ko-KR')}
          </b>
        </p>
      </div>
      {items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {items.map((company) => (
            <li key={company.companyId}>
              <Suspense fallback={<CompanyCard company={company} />}>
                <CompanyCardWithJobs company={company} />
              </Suspense>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-gray-50 py-16 text-center text-sm text-gray-500">
          {q ? `'${q}'에 맞는 기업이 없어요.` : '등록된 기업이 없어요.'}
        </p>
      )}
      {data?.pageInfo && data.pageInfo.totalPages > 1 ? (
        <NumberedPagination
          pageInfo={data.pageInfo}
          buildHref={(target) => buildCompanyListHref({ page: target, q })}
        />
      ) : null}
    </div>
  );
}
