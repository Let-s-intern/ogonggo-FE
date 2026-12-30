import type { UserCompanyDetailResponse } from '@ogonggo/api';
import { cn } from '@ogonggo/ui';
import { formatWon, formatWonShort } from '@/entities/company/model/format';
import { formatDateDots } from '@/shared/lib/localDate';

export interface CompanyStatItem {
  id: 'employees' | 'salary' | 'sales' | 'since';
  label: string;
  value: string;
  note?: string;
  /** `note` 가 증감일 때의 방향. 색을 달리한다. */
  trend?: 'up' | 'down';
}

/** 설립일(없으면 국민연금 가입일)부터 올해까지의 햇수. 설립한 해가 1년차다. */
function yearsSince(date: string): number {
  return new Date().getFullYear() - Number(date.slice(0, 4)) + 1;
}

export function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toLocaleString('ko-KR')}명`;
}

/**
 * 기업관 상세 `기업정보` 의 요약 칸. 값이 있는 것만 직원 수, 평균 연봉, 매출, 업력 순으로 돌려준다.
 * 공고 상세의 `기업 정보` 탭(`widgets/job-detail/ui/CompanyTab.tsx`)도 같은 표기를 쓰려고 이 함수에서 골라 쓴다.
 */
export function companyStats(company: UserCompanyDetailResponse): CompanyStatItem[] {
  const items: CompanyStatItem[] = [];
  if (company.employeeCount !== undefined) {
    items.push({
      id: 'employees',
      label: '직원 수',
      value: `${company.employeeCount.toLocaleString('ko-KR')}명`,
      note:
        company.employeeChange !== undefined && company.employeeChangeMonths !== undefined
          ? `최근 ${company.employeeChangeMonths}개월 ${signed(company.employeeChange)}`
          : undefined,
      trend: (company.employeeChange ?? 0) >= 0 ? 'up' : 'down',
    });
  }
  if (company.avgSalary !== undefined) {
    items.push({
      id: 'salary',
      label: '평균 연봉',
      value: formatWon(company.avgSalary),
      note:
        company.avgSalarySource === 'NPS_ESTIMATE'
          ? '국민연금 보험료 기준'
          : '공시된 1인 평균 연봉',
    });
  }
  if (company.latestFinance?.sales !== undefined) {
    const { year, sales, operatingProfit } = company.latestFinance;
    items.push({
      id: 'sales',
      label: '매출',
      value: formatWonShort(sales),
      note:
        operatingProfit === undefined
          ? `${year}년`
          : `${year}년 · ${operatingProfit < 0 ? '영업손실' : '영업이익'} ${formatWon(Math.abs(operatingProfit))}`,
    });
  }
  const since = company.establishedDate ?? company.npsJoinedDate;
  if (since) {
    items.push({
      id: 'since',
      label: '업력',
      value: `${yearsSince(since)}년차`,
      note: company.establishedDate
        ? `${formatDateDots(company.establishedDate)} 설립`
        : '국민연금 가입일 기준',
    });
  }
  return items;
}

function Stat({
  label,
  value,
  note,
  trend,
  wide,
  white,
}: {
  label: string;
  value: string;
  note?: string;
  trend?: CompanyStatItem['trend'];
  /** 칸 바탕을 흰색으로 한다(`CompanyStatGrid` 의 `tone="white"`). */
  white?: boolean;
  /** 2열 격자에서 두 칸을 다 쓴다. 칸이 홀수일 때 마지막 칸에 줘서 빈 자리를 남기지 않는다. */
  wide?: boolean | string;
}) {
  return (
    <div className={cn('p-5 md:p-6', white ? 'bg-white' : 'bg-blue-00', wide)}>
      <dt className={cn('text-xs md:text-sm', white ? 'text-gray-500' : 'text-gray-600')}>
        {label}
      </dt>
      <dd className="mt-2 text-xl font-bold text-gray-900 md:text-2xl">{value}</dd>
      {note ? (
        <dd
          className={cn(
            'mt-1.5 text-xs',
            !trend && (white ? 'text-gray-500' : 'text-gray-600'),
            trend === 'up' && (white ? 'text-blue-500' : 'font-semibold text-blue-600'),
            trend === 'down' && (white ? 'text-red-500' : 'font-semibold text-red-500'),
          )}
        >
          {note}
        </dd>
      ) : null}
    </div>
  );
}

/**
 * 요약 칸 격자. 좁은 화면은 2열이고 칸이 홀수면 마지막 칸이 한 줄을 쓴다.
 *
 * `tone="white"` 는 칸 바탕이 흰색이고 바깥에 테두리를 두른다 — 흰 바탕만으로는 격자의 가장자리가 보이지 않는다.
 * 채용공고 상세의 `기업 정보` 탭이 쓴다(사용자 요청, 2026-12-26). 기업 상세는 `tone="blue"`(연한 파랑 바탕과 파랑 선)다.
 */
export function CompanyStatGrid({
  items,
  tone = 'blue',
}: {
  items: CompanyStatItem[];
  tone?: 'blue' | 'white';
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-xl border',
        tone === 'white' ? 'border-gray-200 bg-gray-200' : 'border-blue-50 bg-blue-50',
        // 세 칸(매출이 없는 회사)은 한 줄에 셋을 놓는다. 좁은 화면에서는 2열에 마지막 칸이 한 줄을 쓴다.
        items.length === 3 && 'sm:grid-cols-3',
      )}
    >
      {items.map((item, index) => (
        <Stat
          key={item.id}
          label={item.label}
          value={item.value}
          note={item.note}
          trend={item.trend}
          white={tone === 'white'}
          wide={
            items.length % 2 === 1 &&
            index === items.length - 1 &&
            (items.length === 3 ? 'col-span-2 sm:col-span-1' : 'col-span-2')
          }
        />
      ))}
    </dl>
  );
}
