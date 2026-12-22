import { notFound } from 'next/navigation';
import {
  getPublicCompany,
  getPublicCompanyHeadcount,
  getPublicCompanyStructure,
  listPublicCompanies,
  listPublicCompanyFinances,
  listPublicCompanyProducts,
  listPublicFeatureFlags,
  type PageResponseUserCompanySummaryResponse,
  type SuccessResponsePageResponseUserCompanySummaryResponse,
  type SuccessResponseUserCompanyDetailResponse,
  type SuccessResponseUserCompanyFinanceListResponse,
  type SuccessResponseUserCompanyHeadcountResponse,
  type SuccessResponseUserCompanyProductListResponse,
  type SuccessResponseUserCompanyStructureResponse,
  type SuccessResponseUserFeatureFlagListResponse,
  type UserCompanyDetailResponse,
  type UserCompanyFinanceResponse,
  type UserCompanyHeadcountResponse,
  type UserCompanyProductResponse,
  type UserCompanyStructureResponse,
} from '@ogonggo/api';
import { COMPANY_HALL_FLAG } from '../model/flag';

/**
 * 기업관 화면을 서버에서 막는다. 플래그가 꺼져 있거나 읽지 못하면 404 다 — 메뉴만 숨기면 주소를 아는 사람에게는
 * 화면이 그대로 열린다. 헤더 메뉴는 브라우저에서 같은 플래그를 읽는다(`CompanyHallEntry`).
 *
 * 생성 함수는 봉투를 감싸 돌려준다고 선언하지만 `httpClient` 는 본문을 그대로 준다(`useFeatureFlag.ts` 와 같은 사정).
 */
export async function requireCompanyHall(): Promise<void> {
  let enabled = false;
  try {
    const body =
      (await listPublicFeatureFlags()) as unknown as SuccessResponseUserFeatureFlagListResponse;
    enabled = body.data?.items?.find((flag) => flag.key === COMPANY_HALL_FLAG)?.enabled === true;
  } catch {
    enabled = false;
  }
  if (!enabled) {
    notFound();
  }
}

export async function fetchCompanyPage(
  page: number,
  keyword: string | undefined,
  size: number,
): Promise<PageResponseUserCompanySummaryResponse | undefined> {
  const body = (await listPublicCompanies({
    page,
    size,
    keyword,
  })) as unknown as SuccessResponsePageResponseUserCompanySummaryResponse;
  return body.data;
}

/** 404 는 `httpClient` 가 `... failed: 404` 로 던진다. 공고 상세(`fetchJobDetail`)와 같은 규칙으로 `notFound()` 로 바꾼다. */
export async function fetchCompany(companyId: number): Promise<UserCompanyDetailResponse> {
  let body: SuccessResponseUserCompanyDetailResponse;
  try {
    body = (await getPublicCompany(
      companyId,
    )) as unknown as SuccessResponseUserCompanyDetailResponse;
  } catch (error) {
    if (error instanceof Error && error.message.endsWith(': 404')) {
      notFound();
    }
    throw error;
  }
  if (!body.data) {
    notFound();
  }
  return body.data;
}

export interface CompanyExtras {
  headcount?: UserCompanyHeadcountResponse;
  finances: UserCompanyFinanceResponse[];
  structure?: UserCompanyStructureResponse;
  products: UserCompanyProductResponse[];
}

/**
 * 상세 아래 섹션들의 값. 넷 중 하나를 받지 못해도 화면은 연다 — 그 섹션만 빈 것으로 그린다.
 * 공공데이터가 회사마다 비어 있는 일이 흔해 섹션 하나의 실패로 화면 전체를 오류로 만들지 않는다.
 */
export async function fetchCompanyExtras(companyId: number): Promise<CompanyExtras> {
  const [headcount, finances, structure, products] = await Promise.allSettled([
    getPublicCompanyHeadcount(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyHeadcountResponse>,
    listPublicCompanyFinances(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyFinanceListResponse>,
    getPublicCompanyStructure(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyStructureResponse>,
    listPublicCompanyProducts(
      companyId,
    ) as unknown as Promise<SuccessResponseUserCompanyProductListResponse>,
  ]);
  return {
    headcount: headcount.status === 'fulfilled' ? headcount.value.data : undefined,
    finances: finances.status === 'fulfilled' ? (finances.value.data?.items ?? []) : [],
    structure: structure.status === 'fulfilled' ? structure.value.data : undefined,
    products: products.status === 'fulfilled' ? (products.value.data?.items ?? []) : [],
  };
}
