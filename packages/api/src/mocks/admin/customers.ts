import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminCustomerDealResponse,
  AdminCustomerDetailResponse,
  AdminCustomerFilterCountResponse,
  AdminCustomerManagerResponse,
  AdminCustomerMemberCandidateResponse,
  AdminCustomerMemberResponse,
  AdminCustomerRequest,
  AdminCustomerStageRequest,
  AdminCustomerSummaryResponse,
  AdminSalesLeadContractResponse,
} from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES, USER_MEMBER_FIXTURES } from '../fixtures/admin-member';
import { generalMemberName } from './members';
import { matches, notFound, ok, paginate, readPaging } from './paging';
import {
  appendNote,
  appendStageChange,
  clearNotesOf,
  dropNotes,
  kstDay,
  lastContactedDateOf,
  nextScheduledNoteOf,
  notesOf,
} from './salesTimeline';

/**
 * 고객사(`/api/v1/admin/customers`, 백엔드 LC-3685 PR #179). 한 행이 고객사 담당자 한 명이다.
 *
 * 경로·요청·응답은 `AdminCustomerApi` 에서 뽑은 `/v3/api-docs` 그대로다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 * - 목록은 등록 역순. `keyword`(회사명·이름·이메일, 숫자·하이픈·공백만이면 전화번호도 숫자끼리)·`managerUserId`·
 *   `joined`·`hasActiveDeal` 로 거른다. filter-counts 는 `keyword`·`managerUserId` 만 받는다.
 * - 오공고 가입은 연결한 회원이 있거나, 법인 표기·공백을 뺀 회사명이 같은 기업 회원(탈퇴 제외)이 있는 경우다.
 * - 회원 후보는 이메일·이름과 회사·같은 이메일 도메인 중 하나가 맞는 기업 회원이다. 탈퇴 회원은 빼고, 연결이 있으면 비운다.
 * - 단계는 `PATCH .../stage` 로만 바꾼다. 바꾸면 오늘 날짜의 상태변경 메모가 타임라인에 남는다. 수정(PUT)은 단계를 받지 않는다.
 * - 타임라인 메모는 `salesTimeline.ts` 가 리드·고객사 공용으로 가진다. 마지막 컨택일과 다음 일정은 거기서 센다.
 * - `advertisementContracts` 는 상태 무관 전부, `activeDeals` 는 그중 신청·협의 중이다.
 * - 진행 중 딜은 신청·협의 중 계약이다. 누적 거래액은 승인 계약 결제 금액 합이라 픽스처에 값으로 둔다.
 * - 담당자는 회원 픽스처에서 찾고 이름은 일반 회원 목록이 보이는 이름과 같게 한다. 서버는 관리자 회원인지도 보지만 목은 회원인지만 본다.
 *
 * 메모리에만 두어 새로고침하면 처음으로 돌아간다.
 */

type Customer = {
  id: number;
  companyName: string;
  name: string;
  title?: string;
  email?: string;
  phone?: string;
  source?: AdminCustomerSummaryResponse['source'];
  category?: AdminCustomerSummaryResponse['category'];
  managerUserId?: number;
  memo?: string;
  stage: AdminCustomerSummaryResponse['stage'];
  registeredAt: string;
  updatedAt: string;
};

interface Store {
  customers: Customer[];
  /** 고객사별 진행 중 딜. 등록 역순으로 둔다. */
  deals: Map<number, AdminCustomerDealResponse[]>;
  /** 고객사별 끝난 계약(승인·반려). 진행 중 딜과 합쳐 `advertisementContracts` 가 된다. */
  closedContracts: Map<number, AdminCustomerDealResponse[]>;
  /** 고객사별 누적 거래액(원). */
  payments: Map<number, number>;
  /** 고객사별 연결 회원 하나. */
  links: Map<number, number>;
  /** 지운 고객사. 서버는 지운 것을 다시 지워도 성공으로 준다. */
  deletedIds: Set<number>;
  nextId: number;
}

const at = (offset: number) => `${kstDay(offset)}T10:00:00`;

/** 담당자로 쓰는 관리자 회원. 회원 목 첫 번째 회원이 관리자 역할이다. */
const MANAGER_ID = 1;

/** 기업 회원 픽스처의 앞 두 곳과 회사명이 같은 고객사를 둬서 `가입` 과 `후보` 를 목에서도 본다. */
const JOINED_MEMBER = COMPANY_MEMBER_FIXTURES[0];
const CANDIDATE_MEMBER = COMPANY_MEMBER_FIXTURES[1];

function seed(): Store {
  const customers: Customer[] = [
    {
      id: 1,
      stage: 'IN_BUSINESS',
      companyName: JOINED_MEMBER?.companyName ?? '셀리맥스',
      name: '한지우',
      title: '인사 담당',
      email: 'jiwoo@sellymax.com',
      phone: '010-2345-6789',
      source: 'COLD_EMAIL',
      category: 'EDUCATION_PLATFORM',
      managerUserId: MANAGER_ID,
      memo: '계약서는 매년 1월에 갱신. 세금계산서는 회계팀 별도 메일로 발송.',
      registeredAt: at(-28),
      updatedAt: at(-1),
    },
    {
      id: 2,
      stage: 'CONTACT_STARTED',
      companyName: JOINED_MEMBER?.companyName ?? '셀리맥스',
      name: '오세린',
      title: '마케터',
      email: 'serin@sellymax.com',
      source: 'LINKEDIN_DM',
      category: 'EDUCATION_PLATFORM',
      registeredAt: at(-12),
      updatedAt: at(-12),
    },
    {
      id: 3,
      stage: 'IN_DISCUSSION',
      companyName: '클래스101',
      name: '김하늘',
      title: '매니저',
      email: 'hanul@class101.net',
      phone: '02-555-0101',
      source: 'LINKEDIN_DM',
      category: 'EDUCATION_PLATFORM',
      managerUserId: MANAGER_ID,
      memo: '결정권자는 팀장 박서준. 연말 예산 마감이 12월 중순이다.',
      registeredAt: at(-20),
      updatedAt: at(-2),
    },
    {
      id: 4,
      stage: 'CONTACT_STARTED',
      companyName: '와디즈',
      name: '이도윤',
      title: '채용 담당',
      email: 'doyoon@wadiz.com',
      source: 'COLD_EMAIL',
      category: 'ETC',
      registeredAt: at(-18),
      updatedAt: at(-6),
    },
    {
      id: 5,
      stage: 'AWAITING_CONTRACT',
      companyName: CANDIDATE_MEMBER?.companyName ?? '하이퍼앰',
      name: CANDIDATE_MEMBER?.managerName ?? '정민아',
      title: '팀장',
      email: CANDIDATE_MEMBER?.managerEmail ?? 'minah@hyperm.io',
      phone: '010-1234-0000',
      source: 'COLD_CALL',
      managerUserId: MANAGER_ID,
      registeredAt: at(-9),
      updatedAt: at(-3),
    },
    {
      id: 6,
      stage: 'CONTACT_STARTED',
      companyName: '에코마케팅',
      name: '송지안',
      title: '마케팅 리드',
      phone: '010-9876-5432',
      source: 'RESEARCH',
      category: 'ETC',
      registeredAt: at(-6),
      updatedAt: at(-6),
    },
    {
      id: 7,
      stage: 'CONTACT_STARTED',
      companyName: '비나우',
      name: '윤태오',
      source: 'ETC',
      memo: '지인 소개로 받은 연락처. 아직 연락 전.',
      registeredAt: at(-2),
      updatedAt: at(-2),
    },
    // 같은 회사를 다르게 적은 행. 법인 표기·공백이 달라도 한 회사로 묶이는지 본다.
    {
      id: 8,
      stage: 'CONTACT_STARTED',
      companyName: '(주)롯데컬처웍스',
      name: '박서연',
      title: '광고 담당',
      email: 'seoyeon@lottecultureworks.example',
      source: 'COLD_EMAIL',
      registeredAt: at(-1),
      updatedAt: at(-1),
    },
    {
      id: 9,
      stage: 'CONTACT_STARTED',
      companyName: '롯데 컬처웍스',
      name: '최민재',
      source: 'ETC',
      registeredAt: at(-1),
      updatedAt: at(-1),
    },
  ];
  const deal = (
    contractId: number,
    recruitmentTitle: string,
    status: AdminCustomerDealResponse['status'],
    offset: number,
    budgetAmount?: number,
  ): AdminCustomerDealResponse => ({
    contractId,
    recruitmentTitle,
    status,
    budgetAmount,
    registeredAt: at(offset),
  });
  const deals = new Map<number, AdminCustomerDealResponse[]>([
    [
      1,
      [
        deal(31, '2027 상반기 신입 마케터 채용', 'NEGOTIATING', -3, 1_500_000),
        deal(28, '데이터 분석가 인턴 모집', 'REQUESTED', -9),
      ],
    ],
    [3, [deal(33, '콘텐츠 에디터 신입', 'REQUESTED', -1, 800_000)]],
    [5, [deal(35, '그로스 해커 경력직', 'NEGOTIATING', -5, 2_000_000)]],
  ]);
  const closed = (
    contractId: number,
    recruitmentTitle: string,
    status: AdminCustomerDealResponse['status'],
    offset: number,
    budgetAmount: number,
    paymentAmount?: number,
  ): AdminCustomerDealResponse => ({
    contractId,
    recruitmentTitle,
    status,
    budgetAmount,
    paymentAmount,
    registeredAt: at(offset),
  });
  const closedContracts = new Map<number, AdminCustomerDealResponse[]>([
    [1, [closed(22, '2026 하반기 마케터 채용', 'APPROVED', -60, 3_000_000, 2_700_000)]],
    [3, [closed(24, '디자이너 인턴', 'APPROVED', -40, 1_000_000, 900_000)]],
  ]);
  clearNotesOf('CUSTOMER');
  // 타임라인 메모는 공용 저장소에 둔다. 고객사 id 는 시드 순서와 같다.
  appendNote('CUSTOMER', 1, {
    type: 'STAGE_CHANGE',
    date: kstDay(-30),
    fromStage: 'IN_DISCUSSION',
    toStage: 'IN_BUSINESS',
    content: '계약 체결',
  });
  appendNote('CUSTOMER', 1, {
    type: 'RECORD',
    date: kstDay(-3),
    channels: ['EMAIL'],
    content: '상반기 채용 광고 견적 회신',
  });
  appendNote('CUSTOMER', 1, {
    type: 'SCHEDULED',
    date: kstDay(5),
    channels: ['PHONE'],
    content: '견적 확정 전화',
  });
  appendNote('CUSTOMER', 3, {
    type: 'RECORD',
    date: kstDay(-2),
    channels: ['PHONE', 'ONLINE_MEETING'],
    content: '예산 마감 일정 확인',
  });
  appendNote('CUSTOMER', 5, {
    type: 'RECORD',
    date: kstDay(-5),
    channels: ['MESSAGE'],
    content: '견적서 전달',
  });
  const payments = new Map<number, number>([
    [1, 4_200_000],
    [3, 900_000],
  ]);
  return {
    customers,
    deals,
    closedContracts,
    payments,
    links: new Map(),
    deletedIds: new Set(),
    nextId: 10,
  };
}

let store = seed();

const managerOf = (userId: number | undefined): AdminCustomerManagerResponse | undefined => {
  const user = USER_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
  return user ? { userId: user.id, name: generalMemberName(user.id) ?? user.nickname } : undefined;
};

const memberOf = (userId: number): AdminCustomerMemberResponse | undefined => {
  const member = COMPANY_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
  return member
    ? {
        userId: member.id,
        email: member.managerEmail,
        status: member.status,
        organizationName: member.companyName,
        managerName: member.managerName,
      }
    : undefined;
};

/**
 * 같은 회사 도메인으로 보지 않는 메일. `example.com` 은 서버 목록에 없지만 기업 회원 픽스처가 모두 이 도메인이라, 빼지 않으면
 * 그 도메인 고객사 하나에 회원 전부가 후보로 붙는다.
 */
const FREE_MAIL_DOMAINS = new Set([
  'gmail.com',
  'naver.com',
  'daum.net',
  'hanmail.net',
  'kakao.com',
  'example.com',
]);
const domainOf = (email: string | undefined) => email?.split('@')[1]?.toLowerCase();
const normalizeName = (value: string | undefined) => value?.replace(/\s/g, '') ?? '';
const normalizeCompany = (value: string | undefined) =>
  normalizeName(value).replace(/\(주\)|주식회사|㈜/g, '');

function candidatesOf(customer: Customer): AdminCustomerMemberCandidateResponse[] {
  if (store.links.has(customer.id)) return [];
  const candidates: AdminCustomerMemberCandidateResponse[] = [];
  for (const fixture of COMPANY_MEMBER_FIXTURES) {
    if (fixture.status === 'WITHDRAWN') continue;
    const member = memberOf(fixture.id);
    if (!member) continue;
    const reasons: AdminCustomerMemberCandidateResponse['reasons'] = [];
    if (customer.email && customer.email.toLowerCase() === fixture.managerEmail.toLowerCase()) {
      reasons.push('EMAIL');
    }
    if (
      normalizeName(customer.name) === normalizeName(fixture.managerName) &&
      normalizeCompany(customer.companyName) === normalizeCompany(fixture.companyName)
    ) {
      reasons.push('NAME_AND_COMPANY');
    }
    const domain = domainOf(customer.email);
    if (
      domain &&
      !FREE_MAIL_DOMAINS.has(domain) &&
      domain === domainOf(fixture.managerEmail) &&
      !reasons.includes('EMAIL')
    ) {
      reasons.push('EMAIL_DOMAIN');
    }
    if (reasons.length > 0) candidates.push({ member, reasons });
  }
  return candidates;
}

/** 연결한 회원이 있거나 같은 회사명의 기업 회원(탈퇴 제외)이 있으면 가입이다. */
const isJoined = (customer: Customer): boolean =>
  store.links.has(customer.id) ||
  COMPANY_MEMBER_FIXTURES.some(
    (fixture) =>
      fixture.status !== 'WITHDRAWN' &&
      normalizeCompany(fixture.companyName) === normalizeCompany(customer.companyName),
  );

const dealsOf = (customerId: number) => store.deals.get(customerId) ?? [];

const toSummary = (customer: Customer): AdminCustomerSummaryResponse => {
  const { managerUserId, memo: _memo, ...rest } = customer;
  const deals = dealsOf(customer.id);
  return {
    ...rest,
    manager: managerOf(managerUserId),
    joined: isJoined(customer),
    latestActiveDeal: deals[0],
    activeDealCount: deals.length,
    totalPaymentAmount: store.payments.get(customer.id) ?? 0,
    lastContactedDate: lastContactedDateOf('CUSTOMER', customer.id),
    nextScheduledNote: nextScheduledNoteOf('CUSTOMER', customer.id),
  };
};

function toDetail(customer: Customer): AdminCustomerDetailResponse {
  const { latestActiveDeal: _latest, activeDealCount: _count, ...summary } = toSummary(customer);
  const linkedUserId = store.links.get(customer.id);
  return {
    ...summary,
    targetType: 'CUSTOMER',
    memo: customer.memo,
    timelineNotes: notesOf('CUSTOMER', customer.id),
    advertisementContracts: [
      ...dealsOf(customer.id),
      ...(store.closedContracts.get(customer.id) ?? []),
    ].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)),
    activeDeals: dealsOf(customer.id),
    linkedMember: linkedUserId === undefined ? undefined : memberOf(linkedUserId),
    memberCandidates: candidatesOf(customer),
    sameCompanyCustomers: store.customers
      .filter(
        (other) =>
          other.id !== customer.id &&
          normalizeCompany(other.companyName) === normalizeCompany(customer.companyName),
      )
      .sort(byRegisteredDesc)
      .map(({ id, name, title }) => ({ id, name, title })),
  };
}

const byRegisteredDesc = (a: Customer, b: Customer) =>
  b.registeredAt.localeCompare(a.registeredAt) || b.id - a.id;

const findCustomer = (raw: unknown) =>
  store.customers.find((customer) => customer.id === Number(raw));
const customerNotFound = () =>
  HttpResponse.json(notFound('고객사를 찾을 수 없습니다.'), { status: 404 });
const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

/** `keyword` 가 숫자·하이픈·공백뿐이면 전화번호도 숫자끼리 견준다. */
function matchesKeyword(customer: Customer, keyword: string | undefined): boolean {
  if (!keyword) return true;
  if (matches(`${customer.companyName} ${customer.name} ${customer.email ?? ''}`, keyword)) {
    return true;
  }
  if (!/^[\d\-\s]+$/.test(keyword)) return false;
  const digits = keyword.replace(/\D/g, '');
  return digits !== '' && (customer.phone?.replace(/\D/g, '') ?? '').includes(digits);
}

function filterByKeywordAndManager(url: URL): Customer[] {
  const keyword = url.searchParams.get('keyword')?.trim();
  const managerUserId = url.searchParams.get('managerUserId');
  return [...store.customers]
    .sort(byRegisteredDesc)
    .filter((customer) => matchesKeyword(customer, keyword))
    .filter((customer) => !managerUserId || customer.managerUserId === Number(managerUserId));
}

/** 요청의 빈 문자열은 값이 없는 것으로 본다. PUT 은 통째로 바꾸므로 보내지 않은 칸은 지워진다. */
function fromRequest(body: AdminCustomerRequest) {
  const blankToUndefined = (value: string | undefined) =>
    value?.trim() ? value.trim() : undefined;
  return {
    companyName: body.companyName.trim(),
    name: body.name.trim(),
    title: blankToUndefined(body.title),
    email: blankToUndefined(body.email),
    phone: blankToUndefined(body.phone),
    source: body.source,
    category: body.category,
    managerUserId: body.managerUserId,
    memo: blankToUndefined(body.memo),
  };
}

/** 등록·수정 요청의 오류 문구. 문제가 없으면 undefined. */
function validate(body: AdminCustomerRequest): string | undefined {
  if (!body.companyName?.trim() || !body.name?.trim()) return '회사명과 이름은 비울 수 없습니다.';
  if (body.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    return '이메일 형식이 올바르지 않습니다.';
  }
  if (body.managerUserId !== undefined && !managerOf(body.managerUserId)) {
    return '담당자는 관리자 회원이어야 합니다.';
  }
  return undefined;
}

export const customerHandlers: HttpHandler[] = [
  // `:customerId` 보다 앞에 둔다. 아니면 `filter-counts` 를 id 로 받는다.
  http.get('*/api/v1/admin/customers/filter-counts', ({ request }) => {
    const rows = filterByKeywordAndManager(new URL(request.url));
    const joined = rows.filter(isJoined).length;
    const counts: AdminCustomerFilterCountResponse = {
      total: rows.length,
      joined,
      notJoined: rows.length - joined,
      activeDeal: rows.filter((customer) => dealsOf(customer.id).length > 0).length,
    };
    return HttpResponse.json(ok(counts));
  }),

  http.get('*/api/v1/admin/customers', ({ request }) => {
    const url = new URL(request.url);
    const { page, size } = readPaging(url);
    const joined = url.searchParams.get('joined');
    const hasActiveDeal = url.searchParams.get('hasActiveDeal');
    const stage = url.searchParams.get('stage');
    const rows = filterByKeywordAndManager(url)
      .filter((customer) => !stage || customer.stage === stage)
      .filter((customer) => joined === null || isJoined(customer) === (joined === 'true'))
      .filter(
        (customer) =>
          hasActiveDeal === null || dealsOf(customer.id).length > 0 === (hasActiveDeal === 'true'),
      )
      .map(toSummary);
    return HttpResponse.json(ok(paginate(rows, page, size)));
  }),

  http.post('*/api/v1/admin/customers', async ({ request }) => {
    const body = (await request.json()) as AdminCustomerRequest;
    const error = validate(body);
    if (error) return badRequest(error);
    const now = new Date().toISOString();
    const customer: Customer = {
      id: store.nextId++,
      ...fromRequest(body),
      stage: 'CONTACT_STARTED',
      registeredAt: now,
      updatedAt: now,
    };
    store.customers.push(customer);
    return HttpResponse.json(ok(toDetail(customer)), { status: 201 });
  }),

  http.get('*/api/v1/admin/customers/:customerId', ({ params }) => {
    const customer = findCustomer(params.customerId);
    return customer ? HttpResponse.json(ok(toDetail(customer))) : customerNotFound();
  }),

  http.put('*/api/v1/admin/customers/:customerId', async ({ params, request }) => {
    const customer = findCustomer(params.customerId);
    if (!customer) return customerNotFound();
    const body = (await request.json()) as AdminCustomerRequest;
    const error = validate(body);
    if (error) return badRequest(error);
    Object.assign(customer, fromRequest(body), { updatedAt: new Date().toISOString() });
    return HttpResponse.json(ok(toDetail(customer)));
  }),

  http.delete('*/api/v1/admin/customers/:customerId', ({ params }) => {
    const customerId = Number(params.customerId);
    if (!findCustomer(customerId) && !store.deletedIds.has(customerId)) return customerNotFound();
    store.customers = store.customers.filter((customer) => customer.id !== customerId);
    store.links.delete(customerId);
    store.deletedIds.add(customerId);
    dropNotes('CUSTOMER', customerId);
    return HttpResponse.json(ok({}));
  }),

  http.patch('*/api/v1/admin/customers/:customerId/stage', async ({ params, request }) => {
    const customer = findCustomer(params.customerId);
    if (!customer) return customerNotFound();
    const body = (await request.json()) as AdminCustomerStageRequest;
    if (!body.stage) return badRequest('[stage] 단계는 비울 수 없습니다.');
    if (body.stage !== customer.stage) {
      appendStageChange('CUSTOMER', customer.id, customer.stage, body.stage, body.content);
      Object.assign(customer, { stage: body.stage, updatedAt: new Date().toISOString() });
    }
    return HttpResponse.json(ok(toDetail(customer)));
  }),

  http.put('*/api/v1/admin/customers/:customerId/member-link', async ({ params, request }) => {
    const customer = findCustomer(params.customerId);
    if (!customer) return customerNotFound();
    const { userId } = (await request.json()) as { userId: number };
    if (!memberOf(userId)) {
      return HttpResponse.json(notFound('기업 회원을 찾을 수 없습니다.'), { status: 404 });
    }
    store.links.set(customer.id, userId);
    return HttpResponse.json(ok(toDetail(customer)));
  }),

  http.delete('*/api/v1/admin/customers/:customerId/member-link', ({ params }) => {
    const customer = findCustomer(params.customerId);
    if (!customer) return customerNotFound();
    store.links.delete(customer.id);
    return HttpResponse.json(ok({}));
  }),
];

/**
 * 리드를 고객사로 보낸다. 새 고객사를 만들고 상세를 돌려준다. 리드의 칸이 그대로 넘어가고, 단계는 `컨택 시작` 에서 시작하며,
 * 연결한 회원과 광고 계약도 함께 간다. 타임라인 메모는 리드 목이 옮긴 뒤 `customerDetailOf` 로 상세를 다시 만든다.
 */
export function convertLeadToCustomer(input: {
  lead: {
    companyName: string;
    name?: string;
    title?: string;
    contactChannel?: string;
    contact?: string;
    source?: string;
    category?: string;
    managerUserId?: number;
    memo?: string;
  };
  linkedUserId?: number;
  contracts: AdminSalesLeadContractResponse[];
}): AdminCustomerDetailResponse {
  const { lead } = input;
  const now = new Date().toISOString();
  const customer: Customer = {
    id: store.nextId++,
    companyName: lead.companyName,
    name: lead.name ?? '',
    title: lead.title,
    email: lead.contactChannel === 'EMAIL' ? lead.contact : undefined,
    phone: lead.contactChannel === 'PHONE' ? lead.contact : undefined,
    // 리드와 고객사의 출처·카테고리는 같은 값을 쓴다.
    source: lead.source as Customer['source'],
    category: lead.category as Customer['category'],
    managerUserId: lead.managerUserId,
    memo: lead.memo,
    stage: 'CONTACT_STARTED',
    registeredAt: now,
    updatedAt: now,
  };
  store.customers.push(customer);
  if (input.linkedUserId !== undefined) store.links.set(customer.id, input.linkedUserId);
  const active = input.contracts.filter(
    (contract) => contract.status === 'REQUESTED' || contract.status === 'NEGOTIATING',
  );
  const closedOnes = input.contracts.filter((contract) => !active.includes(contract));
  if (active.length > 0) store.deals.set(customer.id, active);
  if (closedOnes.length > 0) store.closedContracts.set(customer.id, closedOnes);
  return toDetail(customer);
}

/** 고객사 상세. 리드 목이 메모를 옮긴 뒤 새 고객사의 상세를 다시 만들 때 쓴다. */
export const customerDetailOf = (customerId: number): AdminCustomerDetailResponse | undefined => {
  const customer = store.customers.find((item) => item.id === customerId);
  return customer ? toDetail(customer) : undefined;
};

/** 타임라인 메모 핸들러가 고객사가 있는지 볼 때 쓴다. */
export const customerExists = (customerId: number): boolean =>
  store.customers.some((customer) => customer.id === customerId);

/** 테스트에서 처음 상태로 돌린다. */
export function resetCustomerStore(): void {
  store = seed();
}
