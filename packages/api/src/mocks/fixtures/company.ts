import type { UserCompanyDetailResponse } from '../../generated/user/models/userCompanyDetailResponse';

/**
 * 기업관 회사 목 데이터와 공고-회사 연결 규칙(명세 `api-spec-company-job-link.md` 3장)의 목 구현.
 *
 * 회사는 목 공고(`./real-jobs-seed.ts`)에 자주 나오는 회사명에 맞춰 몇 곳만 둔다. id 와 숫자는 2026-12-23 운영
 * 기업관 목록·상세 응답에서 옮겼다 — 목 모드에서 기업관 상세(`/api/v1/companies/{companyId}`)는 목이 없어 실서버로
 * 가는데, id 가 같아야 그 화면이 같은 회사를 연다.
 *
 * 연결되지 않는 회사명도 일부러 남긴다(`토스 외 3개 계열사`, `SK inc.(AX)`, `한화시스템/ICT`, faker 회사명, 부트캠프의
 * `새싹 온라인`). 응답의 `companyId` 가 null 인 경우를 화면에서 볼 수 있게 하려는 것이다. `한화시스템/ICT` 는 어드민
 * 목(`../admin/companyJobNames.ts`)에서 한화시스템(296)의 별칭으로 더해 보는 후보다.
 */
export type CompanyFixture = Pick<
  UserCompanyDetailResponse,
  | 'companyId'
  | 'name'
  | 'legalName'
  | 'size'
  | 'industry'
  | 'employeeCount'
  | 'establishedDate'
  | 'avgSalary'
  | 'latestFinance'
>;

export const COMPANY_FIXTURES: CompanyFixture[] = [
  {
    companyId: 22,
    name: 'SK텔레콤',
    legalName: 'SK텔레콤(주)',
    size: 'LARGE',
    industry: '무선 및 위성 통신업',
    employeeCount: 5004,
    establishedDate: '1984-04-20',
    avgSalary: 163000000,
    latestFinance: { year: 2025, sales: 17099213000000, operatingProfit: 1073215000000 },
  },
  {
    companyId: 48,
    name: 'LG전자',
    legalName: 'LG전자(주)',
    size: 'LARGE',
    industry: '주방용 전기 기기 제조업',
    employeeCount: 33643,
    establishedDate: '2002-04-01',
    avgSalary: 117000000,
    latestFinance: { year: 2025, sales: 89200882000000, operatingProfit: 2478392000000 },
  },
  {
    companyId: 85,
    name: 'LG CNS',
    legalName: '(주)엘지씨엔에스',
    size: 'LARGE',
    industry: '응용 소프트웨어 개발 및 공급업',
    employeeCount: 6921,
    establishedDate: '1987-01-14',
    avgSalary: 116000000,
    latestFinance: { year: 2025, sales: 6129542718000, operatingProfit: 551828295000 },
  },
  {
    companyId: 127,
    name: '토스',
    legalName: '(주)비바리퍼블리카',
    size: 'LARGE',
    industry: '응용 소프트웨어 개발 및 공급업',
    employeeCount: 2705,
    establishedDate: '2013-04-23',
    avgSalary: 114000000,
    latestFinance: { year: 2025, sales: 2698320674904, operatingProfit: 335975254034 },
  },
  {
    companyId: 146,
    name: '네이버클라우드',
    legalName: '네이버클라우드 주식회사',
    size: 'LARGE',
    industry: '데이터베이스 및 온라인 정보 제공업',
    employeeCount: 1897,
    establishedDate: '2009-05-01',
    avgSalary: 74864184,
  },
  {
    companyId: 185,
    name: '한화솔루션',
    legalName: '한화솔루션(주)',
    size: 'LARGE',
    industry: '석탄화학계 화합물 및 기타 기초 유기화학 물질제조업',
    employeeCount: 5503,
    establishedDate: '1974-04-27',
    avgSalary: 88000000,
    latestFinance: { year: 2025, sales: 13333055000000, operatingProfit: -364759000000 },
  },
  {
    // 토스와 이름이 닮았지만 다른 법인이다. 회사명이 `토스뱅크` 인 공고만 붙고 토스 공고는 붙지 않는다(명세 7장).
    companyId: 291,
    name: '토스뱅크',
    legalName: '토스뱅크 주식회사',
    size: 'MID_SIZED',
    industry: '기타 사무 지원 서비스업',
    employeeCount: 834,
    establishedDate: '2020-01-31',
    avgSalary: 71829489,
  },
  {
    companyId: 296,
    name: '한화시스템',
    legalName: '한화시스템(주)',
    size: 'LARGE',
    industry: '물질 검사, 측정 및 분석 기구 제조업',
    employeeCount: 3508,
    establishedDate: '2000-01-11',
    avgSalary: 108000000,
    latestFinance: { year: 2025, sales: 3664150568020, operatingProfit: 119898725355 },
  },
];

/** 회사별 공고 회사명(별칭, 명세 4장 `company_job_name`). */
export interface CompanyJobNameFixture {
  id: number;
  companyId: number;
  name: string;
  note?: string;
  createdAt: string;
}

/**
 * 별칭 저장소. 어드민 목(A2·A3)이 이 배열을 고치고, 사용자 목은 응답을 만들 때마다 이 배열로 사전을 다시 만든다.
 * 서버 프로세스가 도는 동안 남고, 다시 띄우면 아래 값으로 돌아간다. 처음 값은 웹의 `jobCompanyNames.json` 에서 이
 * 목에 있는 회사의 것만 옮겼다(이름·법인명과 정규화 값이 같은 것은 빼고).
 */
export const COMPANY_JOB_NAMES: CompanyJobNameFixture[] = [
  {
    id: 1,
    companyId: 22,
    name: 'SK telecom',
    note: '공고에는 영문 표기로 올라온다',
    createdAt: '2026-12-23T10:00:00',
  },
  {
    id: 2,
    companyId: 146,
    name: 'NAVER Cloud',
    note: '공고에는 영문 표기로 올라온다',
    createdAt: '2026-12-23T10:00:00',
  },
  {
    id: 3,
    companyId: 185,
    name: '한화솔루션/큐셀',
    note: '공고에 사업장·사업부 이름이 붙어 올라온다',
    createdAt: '2026-12-23T10:00:00',
  },
];

/**
 * 어드민이 직접 지정한 공고의 회사(A5). 값이 null 이면 "어느 회사에도 붙이지 않음" 으로 고정한 것이다. 여기 있는
 * 공고는 규칙(명세 3.3)으로 다시 정하지 않는다.
 */
export const LOCKED_JOB_COMPANY = new Map<number, number | null>();

/**
 * 회사명 비교용 정규화(명세 3.1). 원본은 `apps/web/src/entities/company/model/companyNameIndex.ts` 의
 * `normalizeCompanyName` 이다. 이 패키지는 apps/web 을 가져올 수 없어 같은 규칙을 다시 적는다.
 */
export function normalizeCompanyName(name: string): string {
  return name
    .replace(/[(（]\s*[주유]\s*[)）]|㈜|주식회사|유한회사|유한책임회사|\s/g, '')
    .toLowerCase();
}

/**
 * 정규화한 이름 → 회사 id 사전(명세 3.2). 회사의 이름과 법인명을 넣되 두 회사에 걸리는 이름은 버리고, 그 위에 별칭을
 * 덮어쓴다.
 */
export function buildCompanyNameIndex(): Map<string, number> {
  const index = new Map<string, number>();
  const ambiguous = new Set<string>();
  for (const company of COMPANY_FIXTURES) {
    for (const name of [company.name, company.legalName]) {
      const key = name ? normalizeCompanyName(name) : '';
      if (!key || ambiguous.has(key)) {
        continue;
      }
      const other = index.get(key);
      if (other !== undefined && other !== company.companyId) {
        index.delete(key);
        ambiguous.add(key);
        continue;
      }
      index.set(key, company.companyId);
    }
  }
  for (const alias of COMPANY_JOB_NAMES) {
    index.set(normalizeCompanyName(alias.name), alias.companyId);
  }
  return index;
}

/**
 * 공고를 회사에 붙인 이름(정규화 값). 제목의 대괄호 `[...]` 를 앞에서부터 보고, 없으면 회사명을 본다(명세 3.3).
 * 소괄호는 보지 않는다. 사전에 없으면 `undefined` 다.
 */
export function matchedCompanyKey(
  index: ReadonlyMap<string, number>,
  companyName: string,
  title: string,
): string | undefined {
  for (const match of title.matchAll(/\[([^\]]+)\]/g)) {
    const key = normalizeCompanyName(match[1]!);
    if (index.has(key)) {
      return key;
    }
  }
  const key = normalizeCompanyName(companyName);
  return index.has(key) ? key : undefined;
}

/** 공고의 회사 id. 직접 지정(A5)이 규칙보다 먼저다. 연결되지 않으면 `undefined` 다. */
export function companyIdOfJob(
  index: ReadonlyMap<string, number>,
  job: { id: number; companyName: string; title: string },
): number | undefined {
  if (LOCKED_JOB_COMPANY.has(job.id)) {
    return LOCKED_JOB_COMPANY.get(job.id) ?? undefined;
  }
  const key = matchedCompanyKey(index, job.companyName, job.title);
  return key === undefined ? undefined : index.get(key);
}

/** 부트캠프의 회사 id. 부트캠프는 제목을 보지 않고 운영 회사명만 본다(명세 3.3). */
export function companyIdOfName(
  index: ReadonlyMap<string, number>,
  name: string,
): number | undefined {
  return index.get(normalizeCompanyName(name));
}

/** 어드민 공고 응답에 얹는 연결 칸. 연결된 회사가 없으면 서버처럼 null 이다. */
export function jobCompanyLinkOf(
  index: ReadonlyMap<string, number>,
  job: { id: number; companyName: string; title: string },
): { companyId?: number; linkedCompanyName?: string; companyLocked: boolean } {
  const companyId = companyIdOfJob(index, job);
  const company = COMPANY_FIXTURES.find((fixture) => fixture.companyId === companyId);
  return {
    companyId: (company?.companyId ?? null) as number | undefined,
    linkedCompanyName: (company?.name ?? null) as string | undefined,
    companyLocked: LOCKED_JOB_COMPANY.has(job.id),
  };
}

/** `companyLinkStatus`. 서버처럼 연결된 회사와 고정 여부로 계산한다. */
export function jobCompanyLinkStatusOf(
  index: ReadonlyMap<string, number>,
  job: { id: number; companyName: string; title: string },
): 'UNLINKED' | 'LINKED' | 'EXCLUDED' {
  const link = jobCompanyLinkOf(index, job);
  if (link.companyId != null) {
    return 'LINKED';
  }
  return link.companyLocked ? 'EXCLUDED' : 'UNLINKED';
}
