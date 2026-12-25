import Link from 'next/link';
import type { UserCompanySummaryResponse } from '@ogonggo/api';
import { Badge, SearchInput } from '@ogonggo/ui';
import { fetchCompanyPage } from '@/entities/company/api/companyHall';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';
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
 * 목록 카드 한 장. 채용 중 건수와 최근 공고(썸네일·로고·제목)는 목록 응답의 `recruitingJobCount`·`latestJob` 이다.
 * 공고가 없는 회사는 건수 배지와 최근 공고 줄을 비운다(사용자 결정, 2026-12-26). 줄의 높이는 남겨 카드 높이가 같다.
 */
function CompanyCard({ company }: { company: UserCompanySummaryResponse }) {
  const latest = company.latestJob;
  const count = company.recruitingJobCount;
  return (
    <Link href={`/companies/${company.companyId}`} className="group flex flex-col gap-2">
      <JobThumbnail
        companyName={company.name}
        coverImageUrl={latest?.coverImageUrl}
        logoUrl={latest?.logoUrl}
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
          {count > 0 ? (
            <Badge tone="main" className="px-2 py-0.5 text-xs font-bold">
              채용 중 {count}
            </Badge>
          ) : null}
        </span>
      </div>
      <p className="line-clamp-2 text-base font-bold break-keep text-gray-900 transition-colors group-hover:text-blue-500">
        {company.name}
      </p>
      <p className="h-4 truncate text-xs text-gray-400">
        {latest ? `최근 공고 · ${latest.title}` : null}
      </p>
    </Link>
  );
}

/**
 * 기업관 회사 목록. 내부 확인용이고 카드 구성은 기업관 프로토타입(`company-hall-prototype/app/page.tsx`)의 목록을 따른다:
 * 8:5 썸네일, 법인명과 배지(규모, 채용 중 건수), 회사 이름, 최근 공고 한 줄.
 *
 * 채용 중 건수와 최근 공고는 서버가 회사에 이어 둔 공고로 세어 목록 응답에 함께 준다 — 카드마다 공고를 따로 받지 않는다.
 * 프로토타입의 `채용 많은 순` 정렬은 두지 않았다 — 목록 API 에 그 정렬이 없다.
 * 검색은 자바스크립트 없이도 되도록 `GET` 폼으로 보낸다. 서버가 이름·법인명·별칭(공고 회사명)에서 찾는다.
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
              <CompanyCard company={company} />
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
