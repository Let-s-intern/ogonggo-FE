import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import type { UserCompanyDetailResponse } from '@ogonggo/api';
import {
  fetchCompanyFinances,
  fetchCompanyHeadcount,
  fetchCompanyJobs,
} from '@/entities/company/api/companyHall';
import { COMPANY_DATA_SOURCE_NOTE, formatYearMonth } from '@/entities/company/model/format';
import { jobCompanyNamesOf } from '@/entities/company/model/jobCompanyNames';
import { JobCard } from '@/entities/job/ui/JobCard';
import { ChevronIcon } from '@/shared/ui/icons';
import {
  companyStats,
  CompanyStatGrid,
  FinanceChart,
  HeadcountChart,
  recentFinances,
  type CompanyStatItem,
} from '@/widgets/company-detail';

const OTHER_JOB_COUNT = 4;

/**
 * `기업 정보` 탭의 핵심 숫자: 직원 수, 평균 연봉, 매출, 업력 가운데 값이 있는 것. 기업관 상세의 요약 칸 그대로다(`companyStats`).
 * 하나도 없으면 탭을 만들지 않는다(`JobDetailView`) — 탭 유무를 기업관 상세 응답만으로 정해, 아래의 인원 추이·공고 조회를
 * 기다리지 않는다.
 */
export function companyTabStats(company: UserCompanyDetailResponse): CompanyStatItem[] {
  return companyStats(company);
}

/**
 * 공고 상세의 `기업 정보` 탭(2026-12-23 사용자 요청 "아주 간략하게"). 위에서부터 핵심 숫자, 직원 수 추이, 매출과
 * 영업이익 그래프, 이 회사의 다른 채용 중 공고(공고 카드), 기업관 상세로 가는 링크와 출처다. 값이 없는 것은 그리지 않는다. 표기와 조각은 기업관 상세
 * (`widgets/company-detail`)의 것을 그대로 쓴다.
 *
 * 기업 구조, 지도, 제품, 채용 경향, 회사 소개는 넣지 않는다 —
 * 기업관 상세에 있다. 채용 경향은 마감 공고를 검색어마다 다섯 쪽씩 읽어야 해서 방문이 가장 많은 이 화면에는 무겁다.
 *
 * 핵심 숫자는 이미 받은 기업관 응답으로 바로 그리고, 조회가 더 필요한 두 섹션만 `Suspense` 안에 둔다. `JobDetailTabs` 는
 * 고른 탭만 그리지만 이 내용은 prop 으로 넘어가 고르지 않아도 서버에서 렌더되므로, 그 조회가 공고 본문의 첫 응답을
 * 막지 않게 한다.
 */
export function CompanyTab({
  company,
  stats,
  jobId,
}: {
  company: UserCompanyDetailResponse;
  /** 지금 보는 공고. 다른 채용 중 공고에서 뺀다. */
  jobId: number;
  /** `companyTabStats(company)`. 탭 유무를 정하느라 부르는 쪽이 이미 만든 것을 받는다. */
  stats: CompanyStatItem[];
}) {
  return (
    <div className="flex flex-col gap-10">
      <Section title={company.name}>
        <CompanyStatGrid items={stats} />
      </Section>
      <Suspense fallback={null}>
        <CompanyTabExtras company={company} jobId={jobId} />
      </Suspense>
      <div>
        <Link
          href={`/companies/${company.companyId}`}
          className="flex h-11 items-center justify-center gap-1 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 transition-colors hover:border-blue-500 hover:text-blue-500"
        >
          기업 정보 더 보기
          <ChevronIcon direction="right" className="h-4 w-4" />
        </Link>
        <p className="mt-4 text-xs text-gray-400">{COMPANY_DATA_SOURCE_NOTE}</p>
      </div>
    </div>
  );
}

/** 직원 수 추이, 매출 그래프, 다른 채용 중 공고. 모두 6시간 캐시를 쓰는 조회이고, 받지 못하거나 비면 그 섹션만 빠진다. */
async function CompanyTabExtras({
  company,
  jobId,
}: {
  company: UserCompanyDetailResponse;
  jobId: number;
}) {
  const [headcount, financeItems, { jobs }] = await Promise.all([
    fetchCompanyHeadcount(company.companyId),
    fetchCompanyFinances(company.companyId),
    fetchCompanyJobs(company.companyId, jobCompanyNamesOf(company)),
  ]);
  const otherJobs = jobs.filter((job) => job.id !== jobId).slice(0, OTHER_JOB_COUNT);
  const months = headcount?.items ?? [];
  const finances = recentFinances(financeItems);
  const latestFinance = finances.at(-1);

  return (
    <>
      {months.length >= 2 ? (
        <Section title="직원 수 추이">
          <div className="rounded-xl border border-gray-200 p-5 md:p-6">
            <HeadcountChart items={months} />
            <p className="mt-4 text-xs text-gray-400">
              국민연금 가입자 수 기준 · {formatYearMonth(months[0]!.month)}~
              {formatYearMonth(months.at(-1)!.month)}
            </p>
          </div>
        </Section>
      ) : null}
      {latestFinance ? (
        <Section title="매출과 영업이익">
          <div className="rounded-xl border border-gray-200 p-5 md:p-6">
            <FinanceChart items={finances} />
            <p className="mt-4 text-xs text-gray-400">
              금융위원회 기업 재무정보 · {latestFinance.year}년{' '}
              {latestFinance.consolidated ? '연결' : '별도'} 기준 · 단위: 억원
            </p>
          </div>
        </Section>
      ) : null}
      {otherJobs.length > 0 ? (
        <Section title="이 회사의 다른 채용 중 공고">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {otherJobs.map((job, index) => (
              <li key={job.id} className="min-w-0">
                <JobCard
                  job={job}
                  tracking={{ listSource: 'company_hall', listPosition: index + 1, pageNumber: 1 }}
                  impressionSource="OTHER"
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

/** `공고 분석` 탭(`AnalysisTab`)의 섹션과 같은 모양이다. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-gray-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
