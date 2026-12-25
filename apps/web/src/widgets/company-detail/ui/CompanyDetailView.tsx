import type { ReactNode } from 'react';
import type { UserCompanyFinanceResponse } from '@ogonggo/api';
import { Badge, cn } from '@ogonggo/ui';
import {
  fetchCompany,
  fetchCompanyClosedJobs,
  fetchCompanyExtras,
  fetchCompanyJobs,
} from '@/entities/company/api/companyHall';
import {
  COMPANY_DATA_SOURCE_NOTE,
  COMPANY_SIZE_LABEL,
  formatWon,
  formatYearMonth,
} from '@/entities/company/model/format';
import { buildCompanyJobStats } from '@/entities/company/model/jobStats';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
import { formatDateDots } from '@/shared/lib/localDate';
import { CompanyHiringTrend } from './CompanyHiringTrend';
import { CompanyJobs } from './CompanyJobs';
import { CompanyLocation } from './CompanyLocation';
import { companyStats, CompanyStatGrid, signed } from './CompanyStats';
import { CompanyStructure } from './CompanyStructure';
import { FinanceChart } from './FinanceChart';
import { HeadcountChart } from './HeadcountChart';

const FINANCE_YEARS = 5;
/** 같은 해에 연결과 별도가 함께 오면 연결을 쓴다. 최근 다섯 해를 오래된 해부터 돌려준다. */
export function recentFinances(items: UserCompanyFinanceResponse[]): UserCompanyFinanceResponse[] {
  const byYear = new Map<number, UserCompanyFinanceResponse>();
  for (const item of items) {
    const kept = byYear.get(item.year);
    if (!kept || (item.consolidated && !kept.consolidated)) {
      byYear.set(item.year, item);
    }
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year).slice(-FINANCE_YEARS);
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-gray-100 py-10 first:border-t-0">
      <h2 className="text-xl font-bold text-gray-900 md:text-2xl">{title}</h2>
      {description ? <p className="mt-2 text-sm text-gray-500">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ChartCard({
  title,
  headline,
  range,
  footnote,
  children,
}: {
  title: string;
  headline: ReactNode;
  range: string;
  footnote: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gray-200 p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <p className="mt-2 flex items-center gap-2 text-xl font-bold text-gray-900">{headline}</p>
        </div>
        <span className="shrink-0 pt-1 text-xs text-gray-400">{range}</span>
      </div>
      <div className="mt-6">{children}</div>
      <p className="mt-4 text-xs text-gray-400">{footnote}</p>
    </div>
  );
}

/**
 * 기업관 상세. 시안(`기업관 상세 · Desktop/정보 충분.png`·`정보 부족.png`)의 왼쪽 본문 가운데 사용자 API 가 값을 주는
 * 섹션만 그린다: 기업정보, 인원·재무 현황, 기업 구조, 기업 위치. 값이 없는 칸과 섹션은 그리지 않는다.
 *
 * 오른쪽 `채용 중인 공고` 는 서버가 이 회사에 이어 둔 공고다(`fetchCompanyJobs`, 공고 목록의 `companyId` 조건).
 *
 * `채용 경향` 도 같은 방식으로 받은 공고(모집 중 + 마감)를 집계한 것이다(`CompanyHiringTrend`).
 *
 * 시안에 있지만 API 없음으로 뺀 것: `기업 소식`, `함께 살펴볼 기업`, 브랜드 메시지, `일하는 환경과 조직 문화`, `관심기업`, 조회 수.
 */
export async function CompanyDetailView({ companyId }: { companyId: number }) {
  const [company, extras] = await Promise.all([
    fetchCompany(companyId),
    fetchCompanyExtras(companyId),
  ]);
  const [{ jobs, hasMore }, closedJobs] = await Promise.all([
    fetchCompanyJobs(company.companyId),
    fetchCompanyClosedJobs(company.companyId),
  ]);
  const jobStats = buildCompanyJobStats(jobs, closedJobs, new Date());
  const { headcount, structure, products } = extras;
  const finances = recentFinances(extras.finances);
  const latestFinance = finances.at(-1);
  const months = headcount?.items ?? [];
  const subsidiaries = structure?.subsidiaries ?? [];
  const affiliates = structure?.affiliates ?? [];
  const parents = structure?.parents ?? [];
  const hasStructure = subsidiaries.length + affiliates.length + parents.length > 0;
  const hasNumbers = months.length >= 2 || finances.length > 0;
  const statItems = companyStats(company);
  const sizeLabel = company.size ? COMPANY_SIZE_LABEL[company.size] : undefined;
  const subtitle = [company.legalName, company.industry].filter(Boolean).join(' · ');
  const logoUrl = jobs.find((job) => job.logoUrl)?.logoUrl;

  const nav = [
    { href: '#company-info', label: '기업정보', show: true },
    { href: '#company-numbers', label: '인원·재무', show: hasNumbers },
    { href: '#company-hiring', label: '채용 경향', show: true },
    { href: '#company-structure', label: '기업 구조', show: hasStructure },
    { href: '#company-location', label: '위치', show: Boolean(company.address) },
  ].filter((item) => item.show);

  return (
    <div className="flex w-full max-w-page flex-col">
      <header className="flex items-start gap-4 py-6 md:gap-5 md:py-8">
        {/* 로고는 기업관 응답에 없다. 이 회사의 공고에 붙은 로고가 있으면 그것을 쓰고, 없으면 이름으로 찾는다(`CompanyLogo`). */}
        <CompanyLogo
          companyName={company.name}
          logoUrl={logoUrl}
          className="h-14 w-14 md:h-20 md:w-20"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            {sizeLabel ? (
              <Badge tone="main" className="px-1.5 py-0.5 text-xs">
                {sizeLabel}
              </Badge>
            ) : null}
            {company.corporate ? <Badge className="px-1.5 py-0.5 text-xs">법인</Badge> : null}
            {company.listedMarket ? (
              <Badge className="px-1.5 py-0.5 text-xs">{company.listedMarket} 상장</Badge>
            ) : null}
            {company.startupCertified ? (
              <Badge className="px-1.5 py-0.5 text-xs">창업기업 확인</Badge>
            ) : null}
          </div>
          <h1 className="mt-2 text-2xl font-bold text-gray-900 md:text-3xl">{company.name}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-gray-500">{subtitle}</p> : null}
          {company.address ? (
            <p className="mt-2 flex items-start gap-1 text-sm text-gray-700">
              <span
                aria-hidden="true"
                className="icon-[lucide--map-pin] mt-0.5 size-4 shrink-0 text-gray-500"
              />
              {company.address}
            </p>
          ) : null}
        </div>
      </header>

      <nav
        aria-label="기업 정보 섹션"
        className="-mx-5 flex gap-5 overflow-x-auto border-y border-gray-100 pl-5 text-sm font-medium whitespace-nowrap text-gray-500 [scrollbar-width:none] md:mx-0 md:gap-6 md:pl-0 [&::-webkit-scrollbar]:hidden"
      >
        {nav.map((item) => (
          <a key={item.href} href={item.href} className="py-4 hover:text-gray-900">
            {item.label}
          </a>
        ))}
        {/* 시안 탭 줄 오른쪽의 `채용 중인 공고 N`. 2단이 풀리는 폭(md 미만)에서는 공고 카드가 본문 아래로 내려가
            보이지 않으므로, 이 링크가 그 카드로 데려간다. 좁은 폭에서는 항목이 한 줄에 다 들어가지 않는다 — 이 링크를
            오른쪽에 붙여 두고 섹션 항목만 그 밑으로 가로로 넘긴다. */}
        <a
          href="#company-jobs"
          className="sticky right-0 ml-auto flex shrink-0 items-center gap-1 bg-white py-4 pr-5 pl-3 text-blue-500 shadow-[-12px_0_12px_-4px_white] md:pr-0"
        >
          채용 중인 공고 {jobs.length}
          {hasMore ? '+' : ''}
          <span aria-hidden="true" className="icon-[lucide--arrow-up-right] size-3.5" />
        </a>
      </nav>

      {/* lg 이상의 2단 비율은 공고 상세(`JobDetailView`)와 같다. 공고 상세는 lg 미만에서 2단을 풀지만, 여기는 오른쪽이
          공고 카드 하나뿐이라 md 부터 280px 열로 옆에 둔다 — 풀면 카드가 긴 본문 맨 아래로 내려가 보이지 않는다. */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[minmax(0,739fr)_minmax(0,323fr)] lg:gap-15">
        <div className="min-w-0">
          <Section id="company-info" title="기업정보">
            {statItems.length > 0 ? (
              <>
                <CompanyStatGrid items={statItems} />
                <p className="mt-3 text-xs text-gray-400">
                  국민연금공단 · 금융위원회 공시정보 기준
                  {headcount?.latestMonth
                    ? ` · 직원 수 ${formatYearMonth(headcount.latestMonth)}`
                    : ''}
                </p>
              </>
            ) : null}

            {/* 소개 글이 없으면 제목째 뺀다. 운영의 기업관 회사 350곳 모두 소개가 비어 있어(2026-12-26 실측) 빈 안내만 되풀이됐다. */}
            {company.intro ? (
              <>
                <h3 className="mt-8 text-base font-semibold text-gray-900">기업 소개</h3>
                <p className="mt-3 text-sm whitespace-pre-line text-gray-600">{company.intro}</p>
              </>
            ) : null}
            <dl
              className={cn(
                'grid grid-cols-[5rem_minmax(0,1fr)] gap-y-3 text-sm md:grid-cols-[8rem_minmax(0,1fr)]',
                company.intro ? 'mt-5' : 'mt-8',
              )}
            >
              {company.legalName ? (
                <>
                  <dt className="text-gray-500">법인명</dt>
                  <dd className="text-gray-900">{company.legalName}</dd>
                </>
              ) : null}
              {company.industry ? (
                <>
                  <dt className="text-gray-500">업종</dt>
                  <dd className="text-gray-900">{company.industry}</dd>
                </>
              ) : null}
              {company.establishedDate ? (
                <>
                  <dt className="text-gray-500">설립일</dt>
                  <dd className="text-gray-900">{formatDateDots(company.establishedDate)}</dd>
                </>
              ) : null}
              {company.homepageUrl ? (
                <>
                  <dt className="text-gray-500">홈페이지</dt>
                  <dd className="min-w-0">
                    <a
                      href={company.homepageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-blue-500 hover:underline"
                    >
                      {company.homepageUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </a>
                  </dd>
                </>
              ) : null}
              {products.length > 0 ? (
                <>
                  <dt className="text-gray-500">제품·서비스</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1 text-gray-900">
                    {products.map((product) =>
                      product.url ? (
                        <a
                          key={product.name}
                          href={product.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-500 hover:underline"
                        >
                          {product.name}
                        </a>
                      ) : (
                        <span key={product.name}>{product.name}</span>
                      ),
                    )}
                  </dd>
                </>
              ) : null}
            </dl>
          </Section>

          {hasNumbers ? (
            <Section
              id="company-numbers"
              title="인원·재무 현황"
              description="기업의 인원 변화와 재무 실적을 확인해 보세요."
            >
              <div className="flex flex-col gap-4">
                {months.length >= 2 ? (
                  <ChartCard
                    title="직원 수 추이"
                    headline={
                      <>
                        {months.at(-1)!.members.toLocaleString('ko-KR')}명
                        <Badge tone="main" className="px-1.5 py-0.5 text-xs">
                          {signed(months.at(-1)!.members - months[0]!.members)}
                        </Badge>
                      </>
                    }
                    range={`최근 ${months.length}개월`}
                    footnote={`국민연금 가입자 수 기준 · ${formatYearMonth(months[0]!.month)}~${formatYearMonth(months.at(-1)!.month)}`}
                  >
                    <HeadcountChart items={months} />
                  </ChartCard>
                ) : null}
                {latestFinance ? (
                  <ChartCard
                    title="매출과 영업이익"
                    headline={
                      latestFinance.sales === undefined ? '-' : formatWon(latestFinance.sales)
                    }
                    range={`최근 ${finances.length}년`}
                    footnote={`금융위원회 기업 재무정보 · ${latestFinance.year}년 ${latestFinance.consolidated ? '연결' : '별도'} 기준 · 단위: 억원`}
                  >
                    <FinanceChart items={finances} />
                  </ChartCard>
                ) : (
                  <p className="text-xs text-gray-400">
                    재무정보는 공공데이터에서 제공되지 않아 표시하지 않았어요.
                  </p>
                )}
              </div>
            </Section>
          ) : null}

          <Section
            id="company-hiring"
            title="채용 경향"
            description={`오공고에 등록된 공고를 기준으로 집계한 채용 특성이에요.${jobStats.total > 0 ? ` 공고 ${jobStats.total}건 기준` : ''}`}
          >
            <CompanyHiringTrend stats={jobStats} />
          </Section>

          {hasStructure && structure ? (
            <Section
              id="company-structure"
              title="기업 구조"
              description="모회사, 자회사, 계열사를 확인할 수 있어요."
            >
              <CompanyStructure
                companyName={company.name}
                logoUrl={logoUrl}
                structure={structure}
              />
            </Section>
          ) : null}

          {company.address ? (
            <Section id="company-location" title="기업 위치">
              <CompanyLocation address={company.address} />
            </Section>
          ) : null}
        </div>
        <aside id="company-jobs" className="scroll-mt-6 md:pt-10">
          <div className="md:sticky md:top-6">
            <CompanyJobs
              companyId={company.companyId}
              companyName={company.name}
              jobs={jobs}
              hasMore={hasMore}
            />
          </div>
        </aside>
      </div>

      <footer className="border-t border-gray-100 pt-6 text-xs leading-5 text-gray-400">
        <p>{COMPANY_DATA_SOURCE_NOTE}</p>
        <p>기업 규모와 일부 지표는 기준 시점과 산정 방식에 따라 실제 정보와 다를 수 있습니다.</p>
      </footer>
    </div>
  );
}
