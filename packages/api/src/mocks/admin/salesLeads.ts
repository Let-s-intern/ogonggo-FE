import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesLeadContractResponse,
  AdminSalesLeadDetailResponse,
  AdminSalesLeadManagerResponse,
  AdminSalesLeadMemberCandidateResponse,
  AdminSalesLeadMemberResponse,
  AdminSalesLeadStageRequest,
  AdminSalesLeadSummaryResponse,
  CreateAdminSalesLeadRequest,
  ReplaceAdminSalesLeadRequest,
} from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES, USER_MEMBER_FIXTURES } from '../fixtures/admin-member';
import { convertLeadToCustomer, customerDetailOf } from './customers';
import { generalMemberName } from './members';
import { matches, notFound, ok, paginate, readPaging } from './paging';
import {
  appendNote,
  clearNotesOf,
  appendStageChange,
  dropNotes,
  kstDay,
  lastContactedDateOf,
  moveNotes,
  nextScheduledNoteOf,
  notesOf,
} from './salesTimeline';

/**
 * 영업 리드(`/api/v1/admin/sales-leads`, 백엔드 LC-3686 PR #172).
 *
 * 경로·요청·응답은 `ogonggo-api-admin` 의 `/v3/api-docs`(LC-3704 PR #181 이후) 그대로다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 * - 목록은 등록 역순. `stage`·`keyword`(회사명·이름·연락처)·`memberStatus` 로 거른다. 고객사로 보낸 리드는 목록에서 빠진다.
 * - 단계는 `PATCH .../stage` 로만 바꾼다. 바꾸면 오늘 날짜의 상태변경 메모가 타임라인에 남는다. 수정(PUT)은 단계를 받지 않는다.
 * - 타임라인 메모는 `salesTimeline.ts` 가 리드·고객사 공용으로 가진다. 마지막 컨택일과 다음 일정은 거기서 센다.
 * - `customer-conversion` 은 새 고객사를 만들고(201) 리드를 지우며 메모를 고객사로 옮긴다.
 * - 회원 후보는 기업 회원 픽스처와 이메일·이름+회사·이메일 도메인으로 견준다. 사업자번호는 회사 후보다.
 *   서버처럼 탈퇴 회원은 빼고, `후보 아님` 으로 고른 회원도 뺀다.
 * - CSV 는 파싱하지 않는다. 행 수만 세어 만든 척한다. 파일 이름에 `error` 가 들어 있으면 400 을 돌려 오류 표시를 본다.
 *
 * 메모리에만 두어 새로고침하면 처음으로 돌아간다.
 */

type Lead = Omit<
  AdminSalesLeadDetailResponse,
  | 'targetType'
  | 'email'
  | 'phone'
  | 'manager'
  | 'lastContactedDate'
  | 'nextScheduledNote'
  | 'timelineNotes'
  | 'advertisementContracts'
  | 'memberStatus'
  | 'linkedMember'
  | 'memberCandidates'
  | 'companyCandidates'
> & { managerUserId?: number };

interface Store {
  leads: Lead[];
  /** 리드별 광고 계약. 등록 역순으로 둔다. */
  contracts: Map<number, AdminSalesLeadContractResponse[]>;
  /** 리드별 연결 회원 하나. */
  links: Map<number, number>;
  /** 리드별 `후보 아님` 으로 고른 회원. */
  dismissed: Map<number, Set<number>>;
  nextLeadId: number;
}

const at = (offset: number) => `${kstDay(offset)}T10:00:00`;

/** 기업 회원 픽스처 중 하나와 이메일이 같은 리드를 둬서 `후보` 상태를 목에서도 본다. */
const MEMBER_FOR_CANDIDATE = COMPANY_MEMBER_FIXTURES[0];

function seed(): Store {
  const leads: Lead[] = [
    {
      id: 1,
      companyName: '클래스101',
      name: '김하늘',
      title: '매니저',
      contactChannel: 'EMAIL',
      contact: 'hanul@class101.net',
      source: 'LINKEDIN_DM',
      category: 'EDUCATION_PLATFORM',
      websiteUrl: 'https://class101.net',
      stage: 'RESPONDED',
      managerUserId: 1,
      memo: '결정권자는 팀장 박서준. 연말 예산 마감 12월 중순이라 이번 달 안에 제안서 확정 필요.',
      registeredAt: at(-20),
      updatedAt: at(0),
    },
    {
      id: 2,
      companyName: '와디즈',
      name: '이도윤',
      title: '채용 담당',
      contactChannel: 'EMAIL',
      contact: 'doyoon@wadiz.com',
      source: 'COLD_EMAIL',
      category: 'ETC',
      stage: 'CONTACTED',
      registeredAt: at(-18),
      updatedAt: at(-6),
    },
    {
      id: 3,
      companyName: '에코마케팅',
      name: '정민아',
      title: '팀장',
      contactChannel: 'PHONE',
      contact: '010-1234-0000',
      source: 'COLD_CALL',
      stage: 'CONTACTED',
      registeredAt: at(-17),
      updatedAt: at(-6),
    },
    {
      id: 4,
      companyName: MEMBER_FOR_CANDIDATE?.companyName ?? '셀리맥스',
      name: MEMBER_FOR_CANDIDATE?.managerName ?? '한지우',
      title: '인사 담당',
      contactChannel: 'EMAIL',
      contact: MEMBER_FOR_CANDIDATE?.managerEmail ?? 'jiwoo@sellymax.com',
      source: 'COLD_EMAIL',
      stage: 'MEETING',
      managerUserId: 1,
      registeredAt: at(-15),
      updatedAt: at(-4),
    },
    {
      id: 5,
      companyName: '하이퍼앰',
      source: 'RESEARCH',
      stage: 'DISCOVERED',
      registeredAt: at(-10),
      updatedAt: at(-10),
    },
    {
      id: 6,
      companyName: '비나우',
      name: '송지안',
      title: '마케팅 리드',
      contactChannel: 'LINKEDIN',
      contact: 'https://www.linkedin.com/in/jian-song',
      source: 'LINKEDIN_DM',
      stage: 'ON_HOLD',
      memo: '올해 예산 소진. 내년 상반기 다시 연락.',
      registeredAt: at(-30),
      updatedAt: at(-10),
    },
  ];
  const contract = (
    contractId: number,
    recruitmentTitle: string,
    status: AdminSalesLeadContractResponse['status'],
    offset: number,
    budgetAmount?: number,
    paymentAmount?: number,
  ): AdminSalesLeadContractResponse => ({
    contractId,
    recruitmentTitle,
    status,
    budgetAmount,
    paymentAmount,
    registeredAt: at(offset),
  });
  const contracts = new Map<number, AdminSalesLeadContractResponse[]>([
    [
      1,
      [
        contract(41, '2027 상반기 신입 마케터 채용', 'NEGOTIATING', -3, 1_500_000),
        contract(37, '콘텐츠 에디터 인턴', 'REJECTED', -14, 600_000),
      ],
    ],
    [4, [contract(39, '그로스 해커 경력직', 'APPROVED', -8, 2_000_000, 1_800_000)]],
  ]);
  // 타임라인 메모는 공용 저장소에 둔다. 리드 id 는 시드 순서와 같다.
  const seedNote = (
    leadId: number,
    type: 'RECORD' | 'SCHEDULED' | 'STAGE_CHANGE',
    offset: number,
    content: string | undefined,
    extra: {
      channels?: ('PHONE' | 'EMAIL' | 'ONLINE_MEETING' | 'MESSAGE')[];
      from?: string;
      to?: string;
    } = {},
  ) =>
    appendNote('SALES_LEAD', leadId, {
      type,
      date: kstDay(offset),
      channels: extra.channels,
      content,
      fromStage: extra.from,
      toStage: extra.to,
    });
  seedNote(1, 'RECORD', -6, '콜드 DM 발송 (부트캠프 홍보상품)', { channels: ['MESSAGE'] });
  seedNote(1, 'RECORD', -3, '소개서 받아보고 싶다고 회신', { channels: ['EMAIL'] });
  seedNote(1, 'STAGE_CHANGE', -3, undefined, { from: 'CONTACTED', to: 'RESPONDED' });
  seedNote(1, 'RECORD', 0, '통화로 소개서 요청 받아 메일 발송. 다음주 수요일 미팅 합의.', {
    channels: ['PHONE', 'EMAIL'],
  });
  seedNote(1, 'SCHEDULED', 6, '미팅', { channels: ['ONLINE_MEETING'] });
  seedNote(2, 'RECORD', -6, '채용공고 홍보 제안 메일 발송', { channels: ['EMAIL'] });
  seedNote(2, 'SCHEDULED', 2, '팔로업 메일', { channels: ['EMAIL'] });
  seedNote(3, 'RECORD', -6, '콜드콜. 부재중, 재통화 예정', { channels: ['PHONE'] });
  seedNote(3, 'SCHEDULED', 0, '재통화', { channels: ['PHONE'] });
  seedNote(4, 'RECORD', -8, '미팅 진행', { channels: ['OFFLINE_MEETING' as never] });
  seedNote(4, 'RECORD', -4, '제안서 발송', { channels: ['EMAIL'] });
  seedNote(4, 'SCHEDULED', 4, '제안서 회신', { channels: ['EMAIL'] });
  seedNote(5, 'SCHEDULED', 3, '담당자 찾기');
  seedNote(6, 'RECORD', -10, '예산 소진으로 보류 회신', { channels: ['EMAIL'] });
  seedNote(6, 'SCHEDULED', 120, '2027 상반기 재컨택');
  return {
    leads,
    contracts,
    links: new Map(),
    dismissed: new Map(),
    nextLeadId: 7,
  };
}

let store: Store = seedAll();

/** 타임라인 저장소는 고객사 목과 함께 쓰므로 리드 메모만 비우고 다시 채운다. */
function seedAll(): Store {
  clearNotesOf('SALES_LEAD');
  return seed();
}

const memberOf = (userId: number): AdminSalesLeadMemberResponse | undefined => {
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
 * 그 도메인 리드 하나에 회원 전부가 후보로 붙는다.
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
const digits = (value: string | undefined) => value?.replace(/\D/g, '') ?? '';
const normalizeName = (value: string | undefined) => value?.replace(/\s/g, '') ?? '';
const normalizeCompany = (value: string | undefined) =>
  normalizeName(value).replace(/\(주\)|주식회사|㈜/g, '');

function candidatesOf(lead: Lead) {
  const dismissed = store.dismissed.get(lead.id) ?? new Set<number>();
  const person: AdminSalesLeadMemberCandidateResponse[] = [];
  const company: AdminSalesLeadMemberCandidateResponse[] = [];
  for (const fixture of COMPANY_MEMBER_FIXTURES) {
    if (fixture.status === 'WITHDRAWN' || dismissed.has(fixture.id)) continue;
    const member = memberOf(fixture.id);
    if (!member) continue;
    const reasons: AdminSalesLeadMemberCandidateResponse['reasons'] = [];
    const contact = lead.contact?.toLowerCase();
    if (contact && contact === fixture.managerEmail.toLowerCase()) reasons.push('EMAIL');
    if (
      lead.name &&
      normalizeName(lead.name) === normalizeName(fixture.managerName) &&
      normalizeCompany(lead.companyName) === normalizeCompany(fixture.companyName)
    ) {
      reasons.push('NAME_AND_COMPANY');
    }
    const leadDomain = domainOf(lead.contact);
    if (
      leadDomain &&
      !FREE_MAIL_DOMAINS.has(leadDomain) &&
      leadDomain === domainOf(fixture.managerEmail) &&
      !reasons.includes('EMAIL')
    ) {
      reasons.push('EMAIL_DOMAIN');
    }
    if (reasons.length > 0) {
      person.push({ member, reasons });
      continue;
    }
    if (
      lead.businessNumber &&
      digits(lead.businessNumber) === digits(fixture.businessRegistrationNumber)
    ) {
      company.push({ member, reasons: ['BUSINESS_NUMBER'] });
    }
  }
  return { person, company };
}

function memberStatusOf(lead: Lead): AdminSalesLeadSummaryResponse['memberStatus'] {
  if (store.links.has(lead.id)) return 'LINKED';
  const { person, company } = candidatesOf(lead);
  if (person.length > 0) return 'CANDIDATE';
  if (company.length > 0) return 'COMPANY_CANDIDATE';
  return 'NONE';
}

const managerOf = (userId: number | undefined): AdminSalesLeadManagerResponse | undefined => {
  const user = USER_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
  return user ? { userId: user.id, name: generalMemberName(user.id) ?? user.nickname } : undefined;
};

const toSummary = (lead: Lead): AdminSalesLeadSummaryResponse => {
  const { managerUserId, memo: _memo, ...rest } = lead;
  return {
    ...rest,
    manager: managerOf(managerUserId),
    lastContactedDate: lastContactedDateOf('SALES_LEAD', lead.id),
    nextScheduledNote: nextScheduledNoteOf('SALES_LEAD', lead.id),
    memberStatus: memberStatusOf(lead),
  };
};

function toDetail(lead: Lead): AdminSalesLeadDetailResponse {
  const linkedUserId = store.links.get(lead.id);
  const { person, company } = candidatesOf(lead);
  return {
    ...toSummary(lead),
    targetType: 'SALES_LEAD',
    email: lead.contactChannel === 'EMAIL' ? lead.contact : undefined,
    phone: lead.contactChannel === 'PHONE' ? lead.contact : undefined,
    memo: lead.memo,
    timelineNotes: notesOf('SALES_LEAD', lead.id),
    advertisementContracts: store.contracts.get(lead.id) ?? [],
    linkedMember: linkedUserId === undefined ? undefined : memberOf(linkedUserId),
    // 연결되면 후보를 보이지 않는다. 서버도 연결된 리드에는 후보를 비워 준다.
    memberCandidates: linkedUserId === undefined ? person : [],
    companyCandidates: linkedUserId === undefined ? company : [],
  };
}

const findLead = (raw: unknown) => store.leads.find((lead) => lead.id === Number(raw));
const leadNotFound = () => HttpResponse.json(notFound('리드를 찾을 수 없습니다.'), { status: 404 });
const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

/** 요청의 빈 문자열은 값이 없는 것으로 본다. PUT 은 통째로 바꾸므로 보내지 않은 칸은 지워진다. */
function fromRequest(body: CreateAdminSalesLeadRequest | ReplaceAdminSalesLeadRequest) {
  const blankToUndefined = (value: string | undefined) =>
    value?.trim() ? value.trim() : undefined;
  return {
    companyName: body.companyName.trim(),
    name: blankToUndefined(body.name),
    title: blankToUndefined(body.title),
    contactChannel: body.contactChannel,
    contact: blankToUndefined(body.contact),
    source: body.source,
    category: body.category,
    websiteUrl: blankToUndefined(body.websiteUrl),
    businessNumber: blankToUndefined(body.businessNumber),
    managerUserId: body.managerUserId,
    memo: blankToUndefined(body.memo),
  };
}

export const salesLeadHandlers: HttpHandler[] = [
  // `:salesLeadId` 보다 앞에 둔다. 아니면 `stage-counts` 를 id 로 받는다.
  http.get('*/api/v1/admin/sales-leads/stage-counts', () => {
    const counts: Record<string, number> = {};
    for (const lead of store.leads) counts[lead.stage] = (counts[lead.stage] ?? 0) + 1;
    return HttpResponse.json(ok({ total: store.leads.length, counts }));
  }),

  http.get('*/api/v1/admin/sales-leads/member-candidate-counts', () => {
    const statuses = store.leads.map(memberStatusOf);
    return HttpResponse.json(
      ok({
        candidate: statuses.filter((status) => status === 'CANDIDATE').length,
        companyCandidate: statuses.filter((status) => status === 'COMPANY_CANDIDATE').length,
      }),
    );
  }),

  http.post('*/api/v1/admin/sales-leads/csv-import', async ({ request }) => {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return badRequest('[file] 파일을 올려 주세요.');
    }
    if (file.name.includes('error')) {
      return badRequest(
        '[file] 3행 연락 채널: 고를 수 없는 값입니다(팩스). 5행 회사명: 비울 수 없습니다.',
      );
    }
    const text = await file.text();
    const rows = text.split(/\r?\n/).filter((line) => line.trim()).length - 1;
    const createdCount = Math.max(0, rows);
    for (let index = 0; index < createdCount; index += 1) {
      const id = store.nextLeadId++;
      store.leads.unshift({
        id,
        companyName: `CSV 회사 ${id}`,
        stage: 'DISCOVERED',
        registeredAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    return HttpResponse.json(ok({ createdCount, skippedCount: 0 }));
  }),

  http.get('*/api/v1/admin/sales-leads', ({ request }) => {
    const url = new URL(request.url);
    const { page, size } = readPaging(url);
    const stage = url.searchParams.get('stage');
    const keyword = url.searchParams.get('keyword')?.trim();
    const memberStatus = url.searchParams.get('memberStatus');
    const rows = [...store.leads]
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt) || b.id - a.id)
      .filter((lead) => !stage || lead.stage === stage)
      .filter(
        (lead) =>
          !keyword ||
          matches(`${lead.companyName} ${lead.name ?? ''} ${lead.contact ?? ''}`, keyword),
      )
      .map(toSummary)
      .filter((lead) => !memberStatus || lead.memberStatus === memberStatus);
    return HttpResponse.json(ok(paginate(rows, page, size)));
  }),

  http.post('*/api/v1/admin/sales-leads', async ({ request }) => {
    const body = (await request.json()) as CreateAdminSalesLeadRequest;
    if (!body.companyName?.trim() || !body.name?.trim() || !body.stage) {
      return badRequest('회사명, 이름, 단계는 비울 수 없습니다.');
    }
    const now = new Date().toISOString();
    const lead: Lead = {
      id: store.nextLeadId++,
      ...fromRequest(body),
      stage: body.stage,
      registeredAt: now,
      updatedAt: now,
    };
    store.leads.push(lead);
    return HttpResponse.json(ok(toDetail(lead)), { status: 201 });
  }),

  http.get('*/api/v1/admin/sales-leads/:salesLeadId', ({ params }) => {
    const lead = findLead(params.salesLeadId);
    return lead ? HttpResponse.json(ok(toDetail(lead))) : leadNotFound();
  }),

  http.put('*/api/v1/admin/sales-leads/:salesLeadId', async ({ params, request }) => {
    const lead = findLead(params.salesLeadId);
    if (!lead) return leadNotFound();
    const body = (await request.json()) as ReplaceAdminSalesLeadRequest;
    if (!body.companyName?.trim()) {
      return badRequest('회사명은 비울 수 없습니다.');
    }
    Object.assign(lead, fromRequest(body), { updatedAt: new Date().toISOString() });
    return HttpResponse.json(ok(toDetail(lead)));
  }),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId', ({ params }) => {
    store.leads = store.leads.filter((lead) => lead.id !== Number(params.salesLeadId));
    dropNotes('SALES_LEAD', Number(params.salesLeadId));
    return HttpResponse.json(ok({}));
  }),

  http.patch('*/api/v1/admin/sales-leads/:salesLeadId/stage', async ({ params, request }) => {
    const lead = findLead(params.salesLeadId);
    if (!lead) return leadNotFound();
    const body = (await request.json()) as AdminSalesLeadStageRequest;
    if (!body.stage) return badRequest('[stage] 단계는 비울 수 없습니다.');
    if (body.stage !== lead.stage) {
      appendStageChange('SALES_LEAD', lead.id, lead.stage, body.stage, body.content);
      Object.assign(lead, { stage: body.stage, updatedAt: new Date().toISOString() });
    }
    return HttpResponse.json(ok(toDetail(lead)));
  }),

  http.post('*/api/v1/admin/sales-leads/:salesLeadId/customer-conversion', ({ params }) => {
    const lead = findLead(params.salesLeadId);
    if (!lead) return leadNotFound();
    const detail = convertLeadToCustomer({
      lead,
      linkedUserId: store.links.get(lead.id),
      contracts: store.contracts.get(lead.id) ?? [],
    });
    moveNotes(
      { targetType: 'SALES_LEAD', targetId: lead.id },
      { targetType: 'CUSTOMER', targetId: detail.id },
    );
    store.leads = store.leads.filter((item) => item.id !== lead.id);
    store.links.delete(lead.id);
    // 메모를 옮긴 뒤의 고객사 상세를 돌려준다.
    return HttpResponse.json(ok(customerDetailOf(detail.id) ?? detail), { status: 201 });
  }),

  http.put('*/api/v1/admin/sales-leads/:salesLeadId/member-link', async ({ params, request }) => {
    const lead = findLead(params.salesLeadId);
    if (!lead) return leadNotFound();
    const { userId } = (await request.json()) as { userId: number };
    if (!memberOf(userId)) {
      return HttpResponse.json(notFound('기업 회원을 찾을 수 없습니다.'), { status: 404 });
    }
    store.links.set(lead.id, userId);
    return HttpResponse.json(ok(toDetail(lead)));
  }),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId/member-link', ({ params }) => {
    store.links.delete(Number(params.salesLeadId));
    return HttpResponse.json(ok({}));
  }),

  http.post(
    '*/api/v1/admin/sales-leads/:salesLeadId/member-candidate-dismissals',
    async ({ params, request }) => {
      const lead = findLead(params.salesLeadId);
      if (!lead) return leadNotFound();
      const { userId } = (await request.json()) as { userId: number };
      const set = store.dismissed.get(lead.id) ?? new Set<number>();
      set.add(userId);
      store.dismissed.set(lead.id, set);
      return HttpResponse.json(ok(toDetail(lead)));
    },
  ),
];

/** 타임라인 메모 핸들러가 리드가 있는지 볼 때 쓴다. */
export const salesLeadExists = (salesLeadId: number): boolean =>
  store.leads.some((lead) => lead.id === salesLeadId);

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesLeadStore(): void {
  store = seedAll();
}
