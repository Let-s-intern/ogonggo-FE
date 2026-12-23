import Link from 'next/link';
import { Badge } from '@ogonggo/ui';
import { fetchCompanyIfAvailable } from '@/entities/company/api/companyHall';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';

/**
 * 공고 상세 사이드바의 기업 정보 카드. 이 공고의 회사가 기업관에 있을 때(`companyId`) 기업관 상세 응답 하나로 그린다:
 * 규모 배지, 업종, 직원 수, 설립 연도 가운데 값이 있는 것과 기업관 상세로 가는 링크. 표기는 기업관 상세
 * (`widgets/company-detail/ui/CompanyDetailView.tsx`)와 같다 — 규모는 추정값이라 `추정` 을 붙인다.
 *
 * 기업관 응답을 받지 못했거나 네 값이 모두 없으면 그리지 않는다. 링크만 있는 카드는 두지 않는다 — 기업관으로 가는 길은
 * 헤더의 로고와 회사명에 이미 있다. 채용 중 공고 수, 매출, 인원 추이, 지도는 기업관 상세에서 본다.
 */
export async function JobCompanyInfoCard({ companyId }: { companyId: number | undefined }) {
  const company = companyId === undefined ? undefined : await fetchCompanyIfAvailable(companyId);
  if (!company) {
    return null;
  }
  const sizeLabel = company.size ? COMPANY_SIZE_LABEL[company.size] : undefined;
  const rows = [
    { label: '업종', value: company.industry },
    {
      label: '직원 수',
      value:
        company.employeeCount === undefined
          ? undefined
          : `${company.employeeCount.toLocaleString('ko-KR')}명`,
    },
    {
      label: '설립',
      value: company.establishedDate ? `${company.establishedDate.slice(0, 4)}년` : undefined,
    },
  ].filter((row): row is { label: string; value: string } => Boolean(row.value));
  if (!sizeLabel && rows.length === 0) {
    return null;
  }

  return (
    <section className="rounded-xl border border-gray-200 p-5">
      <h2 className="text-sm font-bold text-gray-900">기업 정보</h2>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <p className="min-w-0 text-base font-bold break-keep text-gray-900">{company.name}</p>
        {sizeLabel ? (
          <Badge tone="main" className="px-1.5 py-0.5 text-xs">
            {sizeLabel} 추정
          </Badge>
        ) : null}
      </div>
      {rows.length > 0 ? (
        <dl className="mt-3 grid grid-cols-[4rem_minmax(0,1fr)] gap-y-2 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-gray-500">{row.label}</dt>
              <dd className="break-words text-gray-900">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <Link
        href={`/companies/${company.companyId}`}
        className="mt-4 inline-flex items-center gap-1 rounded-md text-sm font-semibold text-blue-500 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        기업 정보 보기
        <span aria-hidden="true" className="icon-[lucide--arrow-up-right] size-3.5" />
      </Link>
    </section>
  );
}
