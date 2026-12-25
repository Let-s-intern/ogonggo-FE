import Link from 'next/link';
import { fetchCompany, fetchCompanyJobPage } from '@/entities/company/api/companyHall';
import { JobCard } from '@/entities/job/ui/JobCard';
import { ChevronIcon } from '@/shared/ui/icons';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';

const PAGE_SIZE = 24;

/** 주소의 `page`. 자연수가 아니면 1쪽이다(기업 목록의 `parseCompanyListQuery` 와 같은 규칙). */
export function parseCompanyJobsPage(value: string | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/**
 * 한 회사의 모집 중인 공고 목록. 서버가 그 회사에 이어 둔 공고만 받는다(공고 목록의 `companyId` 조건) — 기업 상세의
 * `채용 중인 공고` 건수와 같다. 카드는 채용공고 목록과 같은 `JobCard` 다.
 * 필터·정렬·검색은 두지 않았다. 회사 하나의 공고는 많아야 수십 건이라 최신순 한 줄로 본다.
 */
export async function CompanyJobList({ companyId, page }: { companyId: number; page: number }) {
  const company = await fetchCompany(companyId);
  const { jobs, pageInfo } = await fetchCompanyJobPage(company.companyId, page, PAGE_SIZE);
  const detailHref = `/companies/${company.companyId}`;

  return (
    <div className="flex w-full max-w-page flex-col gap-8">
      <div>
        <Link
          href={detailHref}
          className="inline-flex items-center gap-1 text-sm text-gray-500 transition-colors hover:text-gray-900"
        >
          <ChevronIcon direction="left" className="h-4 w-4" />
          {company.name} 기업 정보
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-gray-900 md:text-3xl">
          {company.name} 채용공고{' '}
          <span className="text-blue-500">{pageInfo.totalElements.toLocaleString('ko-KR')}</span>
        </h1>
        <p className="mt-2 text-sm text-gray-500">지금 모집 중인 공고예요.</p>
      </div>
      {jobs.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {jobs.map((job, index) => (
            <li key={job.id} className="min-w-0">
              <JobCard
                job={job}
                tracking={{
                  listSource: 'company_hall',
                  listPosition: index + 1,
                  pageNumber: pageInfo.pageNum,
                }}
                impressionSource="OTHER"
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-gray-50 py-16 text-center text-sm text-gray-500">
          {page > 1 ? '이 쪽에는 공고가 없어요.' : '지금 모집 중인 공고가 없어요.'}
        </p>
      )}
      {pageInfo.totalPages > 1 ? (
        <NumberedPagination
          pageInfo={pageInfo}
          buildHref={(target) =>
            target > 1 ? `${detailHref}/jobs?page=${target}` : `${detailHref}/jobs`
          }
        />
      ) : null}
    </div>
  );
}
