import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesLeadActivityResponse,
  AdminSalesLeadDetailResponse,
  AdminSalesLeadMemberCandidateResponse,
  AdminSalesLeadMemberResponse,
  AdminSalesLeadSummaryResponse,
  CreateAdminSalesLeadRequest,
  ReplaceAdminSalesLeadRequest,
} from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES } from '../fixtures/admin-member';
import { matches, notFound, ok, paginate, readPaging } from './paging';

/**
 * 영업 리드(`/api/v1/admin/sales-leads`, 백엔드 LC-3686 PR #172).
 *
 * 경로·요청·응답은 배포된 `ogonggo-api-admin` 의 `/v3/api-docs` 그대로다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 * - 목록은 등록 역순. `stage`·`keyword`(회사명·이름·연락처)·`memberStatus` 로 거른다.
 * - 마지막 컨택일은 지우지 않은 컨택 기록 중 가장 늦은 날짜다.
 * - 회원 후보는 기업 회원 픽스처와 이메일·이름+회사·이메일 도메인으로 견준다. 사업자번호는 회사 후보다.
 *   서버처럼 탈퇴 회원은 빼고, `후보 아님` 으로 고른 회원도 뺀다.
 * - CSV 는 파싱하지 않는다. 행 수만 세어 만든 척한다. 파일 이름에 `error` 가 들어 있으면 400 을 돌려 오류 표시를 본다.
 *
 * 메모리에만 두어 새로고침하면 처음으로 돌아간다.
 */

type Lead = Omit<
  AdminSalesLeadDetailResponse,
  | 'activities'
  | 'lastContactedDate'
  | 'memberStatus'
  | 'linkedMember'
  | 'memberCandidates'
  | 'companyCandidates'
>;

interface Store {
  leads: Lead[];
  activities: Map<number, AdminSalesLeadActivityResponse[]>;
  /** 리드별 연결 회원 하나. */
  links: Map<number, number>;
  /** 리드별 `후보 아님` 으로 고른 회원. */
  dismissed: Map<number, Set<number>>;
  nextLeadId: number;
  nextActivityId: number;
}

const kstDay = (offset: number): string => {
  const date = new Date(Date.now() + 9 * 3600_000 + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
};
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
      nextActionDate: kstDay(6),
      nextAction: '미팅',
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
      nextActionDate: kstDay(-2),
      nextAction: '팔로업 메일',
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
      nextActionDate: kstDay(0),
      nextAction: '재통화',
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
      nextActionDate: kstDay(4),
      nextAction: '제안서 회신',
      registeredAt: at(-15),
      updatedAt: at(-4),
    },
    {
      id: 5,
      companyName: '하이퍼앰',
      source: 'RESEARCH',
      stage: 'DISCOVERED',
      nextAction: '담당자 찾기',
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
      nextAction: '2027 상반기 재컨택',
      memo: '올해 예산 소진. 내년 상반기 다시 연락.',
      registeredAt: at(-30),
      updatedAt: at(-10),
    },
  ];
  const activity = (
    id: number,
    offset: number,
    content: string,
  ): AdminSalesLeadActivityResponse => ({
    id,
    contactedDate: kstDay(offset),
    content,
    registeredAt: at(offset),
  });
  const activities = new Map<number, AdminSalesLeadActivityResponse[]>([
    [
      1,
      [
        activity(1, 0, '통화로 소개서 요청 받아 메일 발송. 다음주 수요일 미팅 합의.'),
        activity(2, -3, '소개서 받아보고 싶다고 회신'),
        activity(3, -6, '콜드 DM 발송 (부트캠프 홍보상품)'),
      ],
    ],
    [2, [activity(4, -6, '채용공고 홍보 제안 메일 발송')]],
    [3, [activity(5, -6, '콜드콜. 부재중, 재통화 예정')]],
    [4, [activity(6, -4, '제안서 발송'), activity(7, -8, '미팅 진행')]],
    [6, [activity(8, -10, '예산 소진으로 보류 회신')]],
  ]);
  return {
    leads,
    activities,
    links: new Map(),
    dismissed: new Map(),
    nextLeadId: 7,
    nextActivityId: 9,
  };
}

let store = seed();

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

function lastContactedDate(leadId: number): string | undefined {
  const dates = (store.activities.get(leadId) ?? []).map((activity) => activity.contactedDate);
  return dates.length > 0 ? dates.sort().at(-1) : undefined;
}

function memberStatusOf(lead: Lead): AdminSalesLeadSummaryResponse['memberStatus'] {
  if (store.links.has(lead.id)) return 'LINKED';
  const { person, company } = candidatesOf(lead);
  if (person.length > 0) return 'CANDIDATE';
  if (company.length > 0) return 'COMPANY_CANDIDATE';
  return 'NONE';
}

const toSummary = (lead: Lead): AdminSalesLeadSummaryResponse => ({
  ...lead,
  lastContactedDate: lastContactedDate(lead.id),
  memberStatus: memberStatusOf(lead),
});

function toDetail(lead: Lead): AdminSalesLeadDetailResponse {
  const linkedUserId = store.links.get(lead.id);
  const { person, company } = candidatesOf(lead);
  const activities = [...(store.activities.get(lead.id) ?? [])].sort(
    (a, b) => b.contactedDate.localeCompare(a.contactedDate) || b.id - a.id,
  );
  return {
    ...toSummary(lead),
    activities,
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
    stage: body.stage,
    nextActionDate: blankToUndefined(body.nextActionDate),
    nextAction: blankToUndefined(body.nextAction),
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
    if (!body.companyName?.trim() || !body.stage) {
      return badRequest('회사명과 단계는 비울 수 없습니다.');
    }
    Object.assign(lead, fromRequest(body), { updatedAt: new Date().toISOString() });
    return HttpResponse.json(ok(toDetail(lead)));
  }),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId', ({ params }) => {
    store.leads = store.leads.filter((lead) => lead.id !== Number(params.salesLeadId));
    return HttpResponse.json(ok({}));
  }),

  http.post('*/api/v1/admin/sales-leads/:salesLeadId/activities', async ({ params, request }) => {
    const lead = findLead(params.salesLeadId);
    if (!lead) return leadNotFound();
    const body = (await request.json()) as { contactedDate: string; content: string };
    if (!body.contactedDate || !body.content?.trim()) {
      return badRequest('컨택일과 내용은 비울 수 없습니다.');
    }
    const activity: AdminSalesLeadActivityResponse = {
      id: store.nextActivityId++,
      contactedDate: body.contactedDate,
      content: body.content.trim(),
      registeredAt: new Date().toISOString(),
    };
    store.activities.set(lead.id, [...(store.activities.get(lead.id) ?? []), activity]);
    return HttpResponse.json(ok(activity), { status: 201 });
  }),

  http.put(
    '*/api/v1/admin/sales-leads/:salesLeadId/activities/:activityId',
    async ({ params, request }) => {
      const list = store.activities.get(Number(params.salesLeadId)) ?? [];
      const activity = list.find((item) => item.id === Number(params.activityId));
      if (!activity)
        return HttpResponse.json(notFound('컨택 기록을 찾을 수 없습니다.'), { status: 404 });
      const body = (await request.json()) as { contactedDate: string; content: string };
      if (!body.contactedDate || !body.content?.trim()) {
        return badRequest('컨택일과 내용은 비울 수 없습니다.');
      }
      activity.contactedDate = body.contactedDate;
      activity.content = body.content.trim();
      return HttpResponse.json(ok(activity));
    },
  ),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId/activities/:activityId', ({ params }) => {
    const leadId = Number(params.salesLeadId);
    store.activities.set(
      leadId,
      (store.activities.get(leadId) ?? []).filter((item) => item.id !== Number(params.activityId)),
    );
    return HttpResponse.json(ok({}));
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

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesLeadStore(): void {
  store = seed();
}
