import type { SearchLogUser } from './searchLogBody';

/**
 * `getMyAccount` 응답(`MyAccountResponse`) 가운데 검색 기록에 싣는 칸만. 휴대폰 번호, 사업자번호, 주소, 담당자 이름·연락처,
 * 알림 이메일, 이미지와 홈페이지 주소는 여기에 없어 읽을 수도 없다. 단위 테스트가 Node 에서 돌아 `@ogonggo/api` 를 가져오지
 * 않고 같은 모양만 적는다 — `MyAccountResponse` 를 그대로 넘길 수 있다.
 */
export interface SearchLogAccount {
  userId: number;
  role?: string;
  status?: string;
  email?: string;
  joinedAt?: string;
  profile?: {
    name?: string;
    nickname?: string;
    authProvider?: string;
    university?: string;
    major?: string;
    grade?: string;
    wishField?: string;
    wishJob?: string;
    wishIndustry?: string;
    wishEmploymentType?: string;
    wishCompany?: string;
  };
  companyProfile?: {
    organizationName?: string;
    companyType?: string;
    employeeCountRange?: string;
    industry?: string;
    managerDuty?: string;
  };
}

const COMPANY_ROLE = 'COMPANY';

/**
 * 회원 정보를 본문의 `user`(`search_user` 컬럼 이름)로 옮긴다. 기업 회원은 일반 회원 칸(이름, 이메일, 학교, 희망 조건)을,
 * 일반 회원은 기업 회원 칸을 비운다. 기업 회원의 `email` 은 로그인 이메일이라 일반 회원 칸으로 보고 싣지 않는다.
 */
export function toSearchLogUser(account: SearchLogAccount): SearchLogUser {
  const isCompany = account.role === COMPANY_ROLE;
  const profile = isCompany ? undefined : account.profile;
  const company = isCompany ? account.companyProfile : undefined;
  return {
    user_id: account.userId,
    role: account.role ?? null,
    status: account.status ?? null,
    joined_at: account.joinedAt ?? null,
    name: profile?.name ?? null,
    nickname: profile?.nickname ?? null,
    email: isCompany ? null : (account.email ?? null),
    auth_provider: profile?.authProvider ?? null,
    university: profile?.university ?? null,
    major: profile?.major ?? null,
    grade: profile?.grade ?? null,
    wish_field: profile?.wishField ?? null,
    wish_job: profile?.wishJob ?? null,
    wish_industry: profile?.wishIndustry ?? null,
    wish_employment_type: profile?.wishEmploymentType ?? null,
    wish_company: profile?.wishCompany ?? null,
    organization_name: company?.organizationName ?? null,
    company_type: company?.companyType ?? null,
    employee_count_range: company?.employeeCountRange ?? null,
    industry: company?.industry ?? null,
    manager_duty: company?.managerDuty ?? null,
  };
}
