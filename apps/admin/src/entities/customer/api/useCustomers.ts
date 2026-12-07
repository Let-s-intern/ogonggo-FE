import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  changeCustomerStage,
  createCustomer,
  deleteCustomer,
  getCustomer,
  getCustomerFilterCounts,
  linkCustomerMember,
  listCompanyMembers,
  listCustomers,
  listGeneralMembers,
  replaceCustomer,
  unlinkCustomerMember,
  type AdminCustomerRequest,
  type AdminCustomerStageRequest,
  type GetCustomerFilterCountsParams,
  type ListCustomersParams,
} from '@ogonggo/api/src/admin';
import { companyCandidates } from '@/entities/customer/model/companyCandidates';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';
import { companySearchKeyword, normalizeCompanyName } from '@/shared/lib/companyName';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';

/**
 * 고객사(`비즈니스 > 고객사`, 백엔드 LC-3685). 고객사 한 행 = 고객사 담당자 한 명이고, 회사는 글자로만 있다.
 *
 * 변경은 낙관적으로 하지 않는다. 성공하면 `ALL_KEY` 아래를 모두 다시 읽는다 — 목록의 가입 칸과 필터 칩 숫자가
 * 상세에서 바꾼 회원 연결·회사명에 따라 함께 달라지기 때문이다.
 */
const ALL_KEY = ['admin', 'customers'] as const;

/**
 * 화면 필터. URL 쿼리 그대로라 모두 문자열이고 빈 문자열은 조건 없음이다. `joined`·`hasActiveDeal` 은 `true` 나 빈 값이고
 * `stage` 는 고객사 단계 값이나 빈 값이다.
 */
export type CustomerListFilters = {
  page: number;
  keyword: string;
  managerUserId: string;
  stage: string;
  joined: string;
  hasActiveDeal: string;
};

export function useCustomerList(filters: CustomerListFilters) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'list', filters],
    // 값은 화면 선택지에서 오므로 스펙과 같다. 불리언은 URL 에 `true`·`false` 글자로 실린다.
    queryFn: () => unwrapData(listCustomers(omitEmpty(filters) as unknown as ListCustomersParams)),
  });
}

/** 필터 칩 숫자. 검색어·담당자 조건에 맞는 고객사만 센다(서버 규칙). 칩으로 고른 가입·딜 조건은 받지 않는다. */
export function useCustomerFilterCounts(
  filters: Pick<CustomerListFilters, 'keyword' | 'managerUserId'>,
) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...ALL_KEY, 'filter-counts', filters],
    queryFn: () =>
      unwrapData(getCustomerFilterCounts(omitEmpty(filters) as GetCustomerFilterCountsParams)),
  });
}

export function useCustomerDetail(customerId: number) {
  return useQuery({
    queryKey: [...ALL_KEY, 'detail', customerId],
    queryFn: () => unwrapData(getCustomer(customerId)),
    enabled: Number.isInteger(customerId),
  });
}

/** 성공하면 고객사 화면 전체를 다시 읽는 변경. */
function useCustomerMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL_KEY }),
  });
}

/** 같은 회사 사람 추가도 회사명을 채워 이걸로 한다. 중복은 서버가 막지 않는다. */
export function useCreateCustomer() {
  return useCustomerMutation((body: AdminCustomerRequest) => unwrapData(createCustomer(body)));
}

/** 수정·고정 메모 수정. 통째로 바꾸므로 보내지 않은 선택 칸은 지워진다(서버 규칙). */
export function useReplaceCustomer(customerId: number) {
  return useCustomerMutation((body: AdminCustomerRequest) =>
    unwrapData(replaceCustomer(customerId, body)),
  );
}

/**
 * 소프트 삭제. 오공고 회원 연결도 함께 끊긴다.
 *
 * 지운 고객사의 상세는 다시 읽지 않는다. 상세 모달이 열린 채 다시 읽으면 404 를 세 번 되풀이한 뒤에야 끝나서
 * 삭제 성공 뒤 모달이 닫히기까지 수 초가 걸린다. 목록과 필터 칩 숫자만 다시 읽는다.
 */
export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (customerId: number) => deleteCustomer(customerId),
    onSuccess: (_data, customerId) =>
      queryClient.invalidateQueries({
        queryKey: ALL_KEY,
        predicate: (query) => !(query.queryKey[2] === 'detail' && query.queryKey[3] === customerId),
      }),
  });
}

/**
 * 고객사 단계 변경. 서버가 `STAGE_CHANGE` 타임라인 메모를 함께 남기고, `content` 를 주면 그 메모의 내용이 된다(비워도 된다).
 * 고객사의 다른 칸은 건드리지 않는다.
 */
export function useChangeCustomerStage(customerId: number) {
  return useCustomerMutation((body: AdminCustomerStageRequest) =>
    unwrapData(changeCustomerStage(customerId, body)),
  );
}

/** 오공고 기업 회원 연결·변경. 이미 연결돼 있으면 새 회원으로 바뀐다. */
export function useLinkCustomerMember(customerId: number) {
  return useCustomerMutation((userId: number) =>
    unwrapData(linkCustomerMember(customerId, { userId })),
  );
}

/**
 * 방금 만든 고객사를 기업 회원에 잇는다. `useLinkCustomerMember` 는 고객사 id 를 훅을 만들 때 받는데, 만든 고객사의
 * id 는 저장한 뒤에야 나와서 호출할 때 받는다. 고객사 생성과 연결은 서버에서 따로 도는 두 호출이다.
 */
export function useLinkCreatedCustomerMember() {
  return useCustomerMutation(({ customerId, userId }: { customerId: number; userId: number }) =>
    unwrapData(linkCustomerMember(customerId, { userId })),
  );
}

export function useUnlinkCustomerMember(customerId: number) {
  return useCustomerMutation(() => unlinkCustomerMember(customerId));
}

/** 서버가 한 페이지에 주는 최대 건수(`size` 최대 100). */
const MANAGER_PAGE_SIZE = 100;

/**
 * 담당자 선택 목록. 담당자는 관리자 회원이어야 해서(서버 규칙) 일반 회원 목록을 `role=ADMIN` 으로 거른다.
 * 이름이 없으면 닉네임, 그것도 없으면 이메일을 라벨로 쓴다.
 */
export function useCustomerManagerOptions() {
  return useQuery({
    queryKey: ['admin', 'customer-managers'],
    queryFn: () => unwrapData(listGeneralMembers({ role: 'ADMIN', size: MANAGER_PAGE_SIZE })),
    select: (data) =>
      (data?.items ?? []).map((member) => ({
        value: String(member.userId),
        label: member.name ?? member.nickname ?? member.email ?? `회원 ${member.userId}`,
      })),
  });
}

/** 회원 연결 대화상자의 기업 회원 검색. 검색어가 있을 때만 부른다. */
export function useCustomerMemberSearch(keyword: string) {
  const trimmed = keyword.trim();
  // 전화번호는 `keyword` 가 찾지 못한다. 숫자·하이픈·공백뿐인 7자리 이상이면 전화번호로 보고 `phone` 으로 찾는다.
  // `phone` 은 숫자만 담당자 전화번호와 견주는 같은 값 찾기다(LC-3704).
  const isPhone = /^[\d\-\s]+$/.test(trimmed) && trimmed.replace(/\D/g, '').length >= 7;
  return useQuery({
    queryKey: ['admin', 'customer-member-search', trimmed],
    queryFn: () =>
      unwrapData(
        listCompanyMembers(isPhone ? { phone: trimmed, size: 20 } : { keyword: trimmed, size: 20 }),
      ),
    enabled: trimmed !== '',
  });
}

/** 이름 비교용. 앞뒤 공백을 떼고 대소문자를 가리지 않는다. */
const sameName = (a: string | undefined, b: string) => (a ?? '').trim().toLowerCase() === b;

/**
 * 같은 회사명·이름의 고객사. 서버는 중복을 막지 않아 저장 전에 알리는 데만 쓴다. 회사는 법인 표기·공백을 뺀 값으로
 * (`normalizeCompanyName`, 목록 정렬과 같다) 이름은 정확히 같은 행을 고른다. 회사명과 이름이 모두 있을 때만 부르고,
 * 입력이 멈춘 뒤에 부른다.
 */
export function useCustomerDuplicates(companyName: string, name: string, enabled: boolean) {
  const company = useDebouncedValue(companyName);
  const person = useDebouncedValue(name.trim().toLowerCase());
  const key = normalizeCompanyName(company);
  const keyword = companySearchKeyword(company);
  return useQuery({
    queryKey: [...ALL_KEY, 'duplicates', keyword, key, person],
    queryFn: () => unwrapData(listCustomers({ keyword, size: 100 })),
    select: (data) =>
      (data?.items ?? []).filter(
        (customer) =>
          normalizeCompanyName(customer.companyName) === key && sameName(customer.name, person),
      ),
    enabled: enabled && key !== '' && keyword !== '' && person !== '',
  });
}

/**
 * 회사명 자동완성 후보. 고객사 목록을 `keyword` 로 한 번에 100건까지 가져와 같은 회사끼리 묶는다(`companyCandidates`).
 * 100건을 넘는 회사가 없으면 모두 뜬다. 입력이 멈춘 뒤에 부르고, 글자가 없으면 부르지 않는다.
 */
export function useCustomerCompanyCandidates(companyName: string, enabled: boolean) {
  const typed = useDebouncedValue(companyName, 300);
  const keyword = companySearchKeyword(typed);
  return useQuery({
    queryKey: [...ALL_KEY, 'company-candidates', keyword],
    queryFn: () => unwrapData(listCustomers({ keyword, size: 100 })),
    select: (data) =>
      companyCandidates(
        (data?.items ?? []).map((customer) => customer.companyName),
        typed,
      ),
    enabled: enabled && keyword !== '',
  });
}
