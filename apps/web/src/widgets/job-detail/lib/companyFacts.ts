import type { UserCompanyDetailResponse } from '@ogonggo/api';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';

export type CompanyFactsSource = Pick<
  UserCompanyDetailResponse,
  'size' | 'industry' | 'employeeCount' | 'establishedDate'
>;

/**
 * 공고 상세에 한 줄로 적는 기업 정보: 규모, 업종, 직원 수, 설립 연도 가운데 값이 있는 것(`대기업 · 업종 · 직원 2,721명 · 1946년 설립`).
 */
export function companyFacts(company: CompanyFactsSource): string[] {
  return [
    company.size ? COMPANY_SIZE_LABEL[company.size] : undefined,
    company.industry,
    company.employeeCount === undefined
      ? undefined
      : `직원 ${company.employeeCount.toLocaleString('ko-KR')}명`,
    company.establishedDate ? `${company.establishedDate.slice(0, 4)}년 설립` : undefined,
  ].filter((fact): fact is string => Boolean(fact));
}
