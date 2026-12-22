import Link from 'next/link';
import { Badge, SearchInput } from '@ogonggo/ui';
import { fetchCompanyPage } from '@/entities/company/api/companyHall';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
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
 * 기업관 회사 목록. 검색은 자바스크립트 없이도 되도록 `GET` 폼으로 보낸다 — 제출하면 `?q=` 가 붙은 1쪽이 열린다.
 * 목록 응답은 이름·법인명·규모뿐이라 카드에도 그것만 둔다.
 */
export async function CompanyList({ page, q }: CompanyListQuery) {
  const data = await fetchCompanyPage(page, q, PAGE_SIZE);
  const items = data?.items ?? [];

  return (
    <div className="flex w-full flex-col gap-6">
      <form action="/companies" role="search" className="w-full md:max-w-sm">
        <SearchInput
          name="q"
          defaultValue={q}
          placeholder="기업명으로 검색"
          aria-label="기업명 검색"
          className="h-11"
        />
      </form>
      {items.length > 0 ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((company) => (
            <li key={company.companyId}>
              <Link
                href={`/companies/${company.companyId}`}
                className="flex h-full items-center gap-3 rounded-xl border border-gray-200 p-4 transition-colors hover:border-gray-400"
              >
                <CompanyLogo companyName={company.name} className="h-12 w-12" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-gray-900">{company.name}</p>
                  {company.legalName ? (
                    <p className="mt-0.5 truncate text-xs text-gray-500">{company.legalName}</p>
                  ) : null}
                </div>
                {company.size ? (
                  <Badge tone="main" className="shrink-0 px-1.5 py-0.5 text-xs">
                    {COMPANY_SIZE_LABEL[company.size]}
                  </Badge>
                ) : null}
              </Link>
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
