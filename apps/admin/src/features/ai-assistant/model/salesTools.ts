import { HttpError } from '@ogonggo/api';
import {
  changeSalesLeadKind,
  changeSalesLeadStage,
  createSalesLead,
  createSalesLeadTimelineNote,
  createSalesOption,
  deleteSalesLeads,
  deleteSalesLeadTimelineNote,
  deleteSalesOption,
  getSalesBoard,
  getSalesBoardCalendar,
  getSalesBoardTable,
  getSalesLead,
  getSalesLeadFilterCounts,
  getSalesLeadStageCounts,
  listGeneralMembers,
  listSalesLeads,
  listSalesOptions,
  linkSalesLeadMember,
  listUnlinkedCompanyMembers,
  replaceSalesLead,
  replaceSalesLeadTimelineNote,
  replaceSalesOptionOrder,
  unlinkSalesLeadMember,
  updateSalesOption,
  type AdminSalesBoardCardResponse,
  type AdminSalesLeadContractResponse,
  type AdminSalesLeadMemberCandidateResponse,
  type AdminSalesLeadSummaryResponse,
  type AdminSalesOptionRefResponse,
  type GetSalesBoardCalendarParams,
  type GetSalesBoardParams,
  type ListSalesLeadsParams,
} from '@ogonggo/api/src/admin';
import { isPaidContractSource } from '@/entities/advertisement-contract/lib/contract';
import {
  addSalesLeadsFromMembers,
  changeSalesLeadsOneByOne,
  MAX_SALES_LEADS_PER_BULK,
  type SalesLeadBulkResult,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEADS_QUERY_KEY,
  SALES_OPTIONS_QUERY_KEY,
} from '@/entities/sales-option/api/useSalesOptionMutations';
import {
  salesOptionsOfKind,
  type SalesOption,
  type SalesOptionKind,
} from '@/entities/sales-option/model/options';
import { patchCustomFields } from '@/entities/sales-table/api/useSalesTable';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { type CellValue, customValue } from '@/entities/sales-table/model/value';
import {
  MAX_ADDITIONAL_CONTACTS,
  toReplaceRequest,
  toRequest,
  valuesFrom,
  type SalesLeadFormValues,
  type SalesLeadTextKey,
} from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { unwrapData } from '@/shared/api/unwrapData';
import { companySearchKeyword, normalizeCompanyName } from '@/shared/lib/companyName';
import type { ToolContext } from './tools';

/**
 * AI 비서의 세일즈 도구 실행기(PRD `prd-ai-assistant-sales.md`). 도구의 이름과 인자 모양은 `api/assistant.ts` 의 `TOOLS`
 * 와 같다. `./tools.ts` 의 `runTool`·`describeToolCall` 이 세일즈 도구 이름이면 여기로 넘긴다.
 *
 * 화면이 쓰는 어드민 API 를 그대로 부른다. 리드와 고객사는 한 표(`kind` 가 `LEAD`·`CUSTOMER`)라 경로가 같다.
 *
 * 서버는 없는 값을 `null` 로 주고 생성 타입은 `undefined` 만 적는다. 둘 다 없음으로 보고, 모델에게 돌려줄 JSON 에서는
 * 없는 칸을 뺀다(`dropEmpty`). 결과는 끝에서 자르면 JSON 이 깨져서 목록의 건수를 줄여 상한에 맞춘다(`fitList`).
 */

/** 모델에게 돌려줄 결과의 최대 길이. `./tools.ts` 의 공용 상한과 같다. */
const MAX_RESULT_LENGTH = 12_000;

/** 메모·고정 메모 한 칸에서 넘길 최대 길이. */
const MAX_NOTE_LENGTH = 400;

/**
 * 도구가 다루는 옵션 종류. 리드 단계(`STAGE`)는 세일즈 보드 리드 칸반과 리드 표 단계 칸이 다시 써서 넣는다(2026-12-17).
 * 딜 단계는 다른 목록이고 세일즈 도구로는 다루지 않는다.
 */
const SALES_OPTION_KINDS: readonly SalesOptionKind[] = [
  'STAGE',
  'SOURCE',
  'CATEGORY',
  'NOTE_CHANNEL',
  'CONTACT_CHANNEL',
];

/** 서버가 한 페이지에 주는 최대 건수(`size` 최대 100). */
const MAX_PAGE_SIZE = 100;

/** 세일즈 도구 이름. `./tools.ts` 가 이 이름이면 `runSalesTool` 로 넘긴다. */
export const SALES_TOOL_NAMES: ReadonlySet<string> = new Set([
  'list_sales_options',
  'search_sales_leads',
  'get_sales_lead',
  'get_sales_board',
  'count_sales_leads',
  'get_sales_calendar',
  'list_unlinked_sales_members',
  'get_sales_table_columns',
  'filter_sales_leads',
  'create_sales_option',
  'rename_sales_option',
  'reorder_sales_options',
  'delete_sales_option',
  'create_sales_lead',
  'update_sales_lead',
  'change_sales_lead_kind',
  'delete_sales_leads',
  'change_sales_lead_stages',
  'update_sales_lead_custom_fields',
  'add_sales_note',
  'update_sales_note',
  'delete_sales_note',
  'link_sales_lead_member',
  'unlink_sales_lead_member',
  'import_sales_members',
]);

/** 옵션 종류의 화면 이름. 결과 글에 쓴다. */
const OPTION_KIND_LABELS: Record<SalesOptionKind, string> = {
  STAGE: '단계',
  SOURCE: '첫 연락 수단',
  CATEGORY: '카테고리',
  NOTE_CHANNEL: '메모 채널',
  CONTACT_CHANNEL: '추가 연락수단',
};

/** 사용자에게 보일 진행 문구. 세일즈 도구가 아니면 `null`. */
export function describeSalesToolCall(name: string, args: Record<string, unknown>): string | null {
  switch (name) {
    case 'list_sales_options':
      return '세일즈 옵션 목록 읽기';
    case 'search_sales_leads':
      return args.keyword ? `리드·고객사 검색: ${String(args.keyword)}` : '리드·고객사 검색';
    case 'get_sales_lead':
      return `리드·고객사 ${String(args.salesLeadId)} 읽기`;
    case 'get_sales_board':
      return '세일즈 보드 읽기';
    case 'count_sales_leads':
      return '리드·고객사 건수 세기';
    case 'get_sales_calendar':
      return `세일즈 캘린더 읽기: ${String(args.from)} ~ ${String(args.to)}`;
    case 'list_unlinked_sales_members':
      return '리드에 없는 비즈니스 회원 읽기';
    case 'get_sales_table_columns':
      return '리드 표 열 목록 읽기';
    case 'filter_sales_leads':
      return '조건으로 리드·고객사 거르기';
    case 'create_sales_option':
      return `세일즈 옵션 추가: ${String(args.name)}`;
    case 'rename_sales_option':
      return `세일즈 옵션 ${String(args.salesOptionId)} 이름 바꾸기: ${String(args.name)}`;
    case 'reorder_sales_options':
      return '세일즈 옵션 순서 바꾸기';
    case 'delete_sales_option':
      return `세일즈 옵션 ${String(args.salesOptionId)} 삭제`;
    case 'create_sales_lead':
      return `${args.kind === 'CUSTOMER' ? '고객사' : '리드'} 추가: ${String(args.companyName)} ${String(args.name ?? '')}`.trim();
    case 'update_sales_lead':
      return `리드·고객사 ${String(args.salesLeadId)} 수정`;
    case 'change_sales_lead_kind':
      return `리드·고객사 ${String(args.salesLeadId)} 를 ${args.kind === 'CUSTOMER' ? '고객사' : '리드'}로 바꾸기`;
    case 'delete_sales_leads':
      return `리드·고객사 ${Array.isArray(args.salesLeadIds) ? args.salesLeadIds.length : 0}건 삭제`;
    case 'change_sales_lead_stages':
      return `리드·고객사 ${Array.isArray(args.salesLeadIds) ? args.salesLeadIds.length : 0}건 단계 바꾸기`;
    case 'update_sales_lead_custom_fields':
      return `리드·고객사 ${Array.isArray(args.salesLeadIds) ? args.salesLeadIds.length : 0}건 리드 표 열 값 바꾸기`;
    case 'add_sales_note':
      return `리드·고객사 ${String(args.salesLeadId)} 에 ${args.type === 'SCHEDULED' ? '예정' : '기록'} 메모 추가`;
    case 'update_sales_note':
      return `리드·고객사 ${String(args.salesLeadId)} 메모 ${String(args.noteId)} 수정`;
    case 'delete_sales_note':
      return `리드·고객사 ${String(args.salesLeadId)} 메모 ${String(args.noteId)} 삭제`;
    case 'link_sales_lead_member':
      return `리드·고객사 ${String(args.salesLeadId)} 에 회원 ${String(args.userId)} 연결`;
    case 'unlink_sales_lead_member':
      return `리드·고객사 ${String(args.salesLeadId)} 회원 연결 끊기`;
    case 'import_sales_members':
      return Array.isArray(args.userIds)
        ? `비즈니스 회원 ${args.userIds.length}명을 리드로 추가`
        : '리드에 없는 비즈니스 회원 모두 리드로 추가';
    default:
      return null;
  }
}

const int = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
const text = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;
const bool = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
const oneOf = <T extends string>(value: unknown, values: readonly T[]) =>
  values.includes(value as T) ? (value as T) : undefined;
const clipText = (value: string | null | undefined, max = MAX_NOTE_LENGTH) =>
  value != null && value.length > max ? `${value.slice(0, max)} (이하 생략)` : value;

/** 값이 없는 칸(`null`·`undefined`·빈 글자)을 뺀 객체. 모델에게 돌려줄 JSON 을 줄인다. */
function dropEmpty<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== null && item !== undefined && item !== ''),
  ) as Partial<T>;
}

/** 옵션 `{ id, name }` 의 이름. 없으면 `undefined`. */
const optionName = (ref: AdminSalesOptionRefResponse | null | undefined) => ref?.name;

/**
 * 목록을 상한 안에 넣는다. 다 넣은 JSON 이 길면 뒤에서부터 덜어 낸다. `render` 는 넣을 항목을 받아 결과 객체를 만들고,
 * 덜어 냈으면 `shown` 에 실은 수가 붙는다.
 */
function fitList<T>(
  items: readonly T[],
  render: (shown: readonly T[], cut: { shown: number } | null) => unknown,
): string {
  let count = items.length;
  for (;;) {
    const shown = items.slice(0, count);
    const result = JSON.stringify(render(shown, count < items.length ? { shown: count } : null));
    if (result.length <= MAX_RESULT_LENGTH || count === 0) {
      return result;
    }
    count = Math.floor(count * 0.8);
  }
}

/** 서버 오류를 모델이 읽을 글로. 서버 JSON 오류면 코드와 문구, 아니면 오류 글. */
function failureText(error: unknown): string {
  if (error instanceof HttpError) {
    let code = '';
    try {
      const parsed = JSON.parse(error.body) as { code?: unknown };
      code = typeof parsed.code === 'string' ? ` ${parsed.code}` : '';
    } catch {
      // JSON 이 아닌 본문이다.
    }
    return `도구 실행에 실패했습니다(${error.status}${code}): ${serverErrorMessage(error) ?? error.message}`;
  }
  return `도구 실행에 실패했습니다: ${error instanceof Error ? error.message : String(error)}`;
}

/** 담당자로 고를 수 있는 관리자. 담당자는 관리자 회원이어야 한다(서버 규칙, `useSalesManagerOptions`). */
async function salesManagers() {
  const page = await unwrapData(listGeneralMembers({ role: 'ADMIN', size: MAX_PAGE_SIZE }));
  return (page?.items ?? []).map((member) => ({
    userId: member.userId,
    name: member.name ?? member.nickname ?? member.email ?? `회원 ${member.userId}`,
  }));
}

async function listOptions(args: Record<string, unknown>): Promise<string> {
  const kind = oneOf(args.kind, SALES_OPTION_KINDS);
  const [options, managers] = await Promise.all([
    unwrapData(listSalesOptions()),
    kind ? Promise.resolve(null) : salesManagers(),
  ]);
  const items = options?.items ?? [];
  const kinds = kind ? [kind] : SALES_OPTION_KINDS;
  return JSON.stringify({
    ...Object.fromEntries(
      kinds.map((each) => [
        each,
        salesOptionsOfKind(items, each).map((option, index) =>
          dropEmpty({
            id: option.id,
            name: option.name,
            order: index + 1,
            usageCount: option.usageCount,
            fixedFirst: option.fixedFirst || undefined,
          }),
        ),
      ]),
    ),
    ...(managers ? { managers } : {}),
  });
}

/** 다음 예정 `{ date, content }`. 없으면 `undefined`. */
const scheduled = (note: { date: string; content?: string | null } | null | undefined) =>
  note ? dropEmpty({ date: note.date, content: clipText(note.content, 100) }) : undefined;

async function searchLeads(args: Record<string, unknown>): Promise<string> {
  const size = Math.min(int(args.size) ?? 20, 50);
  const params: ListSalesLeadsParams = {
    page: int(args.page) ?? 1,
    size,
    kind: oneOf(args.kind, ['LEAD', 'CUSTOMER'] as const),
    keyword: text(args.keyword),
    stageOptionId: int(args.stageOptionId),
    categoryOptionId: int(args.categoryOptionId),
    managerUserId: int(args.managerUserId),
    memberStatus: oneOf(args.memberStatus, [
      'LINKED',
      'CANDIDATE',
      'COMPANY_CANDIDATE',
      'NONE',
    ] as const),
    joined: bool(args.joined),
    hasActiveDeal: bool(args.hasActiveDeal),
  };
  const page = await unwrapData(listSalesLeads(dropEmpty(params)));
  return fitList(page?.items ?? [], (rows, cut) => ({
    total: page?.pageInfo.totalElements ?? 0,
    page: params.page,
    totalPages: page?.pageInfo.totalPages ?? 0,
    ...cut,
    items: rows.map((lead) =>
      dropEmpty({
        id: lead.id,
        kind: lead.kind,
        company: lead.companyName,
        name: lead.name,
        title: lead.title,
        stage: lead.stage.name,
        stageOptionId: lead.stage.id,
        category: optionName(lead.category),
        nextScheduled: scheduled(lead.nextScheduledNote),
        lastContactedDate: lead.lastContactedDate,
      }),
    ),
  }));
}

const memberCandidate = (candidate: AdminSalesLeadMemberCandidateResponse) =>
  dropEmpty({
    userId: candidate.member.userId,
    email: candidate.member.email,
    organizationName: candidate.member.organizationName,
    managerName: candidate.member.managerName,
    reasons: candidate.reasons.join(','),
  });

/** 계약 한 건. 없는 금액·날짜(`null`)는 뺀다. 게시 기간·상품 수는 승인된 유료 광고 신청을 말할 때 쓴다. */
const contract = (item: AdminSalesLeadContractResponse) =>
  dropEmpty({
    contractId: item.contractId,
    contractName: item.contractName,
    recruitmentTitle: item.recruitmentTitle,
    status: item.status,
    // 유료 광고 안에서 광고 신청(APPLICATION_FORM)과 세일즈가 만든 어드민 등록(ADMIN)을 가른다.
    source: item.source,
    budgetAmount: item.budgetAmount,
    paymentAmount: item.paymentAmount,
    startDate: item.startDate,
    endDate: item.endDate,
    productCount: item.productCount,
    registeredAt: item.registeredAt,
  });

/** 상세에 싣는 목록의 최대 건수. 타임라인 메모는 상한에 맞춰 더 줄인다. */
const MAX_DETAIL_ITEMS = 10;

async function readLead(args: Record<string, unknown>): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  if (!salesLeadId) {
    return 'salesLeadId 가 올바르지 않습니다.';
  }
  const lead = await unwrapData(getSalesLead(salesLeadId));
  if (!lead) {
    return `리드·고객사 ${salesLeadId} 를 찾지 못했습니다.`;
  }
  const notes = lead.timelineNotes ?? [];
  // 상세 모달과 같게 경로로 나눈다. 어드민 등록 계약(LC-3730)은 유료 광고에 든다. 연결한 회원이 없으면 둘 다 비어 있다(서버 LC-3708).
  const contracts = lead.advertisementContracts ?? [];
  const paidApplications = contracts.filter((item) => isPaidContractSource(item.source));
  const jobPostings = contracts.filter((item) => item.source === 'COMPANY_POSTING');
  return fitList(notes, (shown, cut) =>
    dropEmpty({
      id: lead.id,
      kind: lead.kind,
      companyName: lead.companyName,
      name: lead.name,
      title: lead.title,
      email: lead.email,
      phone: lead.phone,
      additionalContacts: (lead.additionalContacts ?? []).map((line) => ({
        channel: line.channel.name,
        channelOptionId: line.channel.id,
        value: line.value,
      })),
      source: lead.source ?? undefined,
      category: lead.category ?? undefined,
      websiteUrl: lead.websiteUrl,
      businessNumber: lead.businessNumber,
      stage: lead.stage,
      manager: lead.manager ?? undefined,
      memo: clipText(lead.memo, 2_000),
      memberStatus: lead.memberStatus,
      joined: lead.joined,
      linkedMember: lead.linkedMember
        ? dropEmpty({
            userId: lead.linkedMember.userId,
            email: lead.linkedMember.email,
            status: lead.linkedMember.status,
            organizationName: lead.linkedMember.organizationName,
            managerName: lead.linkedMember.managerName,
          })
        : undefined,
      memberCandidates: (lead.memberCandidates ?? [])
        .slice(0, MAX_DETAIL_ITEMS)
        .map(memberCandidate),
      companyCandidates: (lead.companyCandidates ?? [])
        .slice(0, MAX_DETAIL_ITEMS)
        .map(memberCandidate),
      lastContactedDate: lead.lastContactedDate,
      nextScheduled: scheduled(lead.nextScheduledNote),
      activeDealCount: lead.activeDealCount,
      totalPaymentAmount: lead.totalPaymentAmount,
      activeDeals: (lead.activeDeals ?? []).slice(0, MAX_DETAIL_ITEMS).map(contract),
      paidApplicationCount: paidApplications.length,
      paidApplications: paidApplications.slice(0, MAX_DETAIL_ITEMS).map(contract),
      jobPostingCount: jobPostings.length,
      jobPostings: jobPostings.slice(0, MAX_DETAIL_ITEMS).map(contract),
      sameCompanyPeople: (lead.sameCompanyPeople ?? [])
        .slice(0, 20)
        .map((person) =>
          dropEmpty({ id: person.id, kind: person.kind, name: person.name, title: person.title }),
        ),
      timelineNoteCount: notes.length,
      ...cut,
      timelineNotes: shown.map((note) =>
        dropEmpty({
          id: note.id,
          type: note.type,
          date: note.date,
          channels: (note.channels ?? []).map((channel) => channel.name).join(', '),
          content: clipText(note.content),
          fromStage: note.fromStage,
          toStage: note.toStage,
          author: note.author?.name,
        }),
      ),
      registeredAt: lead.registeredAt,
      updatedAt: lead.updatedAt,
    }),
  );
}

/** 보드·캘린더가 함께 받는 필터. 칸반 화면의 필터와 같다. */
function boardFilters(args: Record<string, unknown>): GetSalesBoardParams {
  return dropEmpty({
    kind: oneOf(args.kind, ['LEAD', 'CUSTOMER'] as const),
    stageOptionId: int(args.stageOptionId),
    sourceOptionId: int(args.sourceOptionId),
    categoryOptionId: int(args.categoryOptionId),
    managerUserId: int(args.managerUserId),
    quarter: text(args.quarter),
    keyword: text(args.keyword),
  });
}

async function readBoard(args: Record<string, unknown>): Promise<string> {
  const limit = Math.min(int(args.limit) ?? 50, 200);
  const board = await unwrapData(getSalesBoard(boardFilters(args)));
  const cards = (board?.cards ?? []).slice(0, limit);
  return fitList(cards, (shown, cut) => ({
    total: board?.total ?? 0,
    columns: (board?.columns ?? []).map((column) =>
      dropEmpty({
        stageOptionId: column.stageOptionId,
        name: column.name,
        fixedFirst: column.fixedFirst || undefined,
        count: column.count,
        amount: column.amount,
      }),
    ),
    shown: cut?.shown ?? shown.length,
    cards: shown.map((card) =>
      dropEmpty({
        id: card.id,
        kind: card.kind,
        company: card.companyName,
        name: card.name,
        title: card.title,
        stage: card.stage.name,
        stageOptionId: card.stage.id,
        source: optionName(card.source),
        category: optionName(card.category),
        manager: card.manager?.name,
        lastContactedDate: card.lastContactedDate,
        scheduled: card.scheduledNote
          ? dropEmpty({
              date: card.scheduledNote.date,
              content: clipText(card.scheduledNote.content, 100),
              overdue: card.scheduledNote.overdue || undefined,
            })
          : undefined,
        stageEnteredDate: card.stageEnteredDate,
        contractAmount: card.contract?.amount,
      }),
    ),
  }));
}

async function countLeads(args: Record<string, unknown>): Promise<string> {
  const filters = dropEmpty({
    kind: oneOf(args.kind, ['LEAD', 'CUSTOMER'] as const),
    categoryOptionId: int(args.categoryOptionId),
    keyword: text(args.keyword),
    managerUserId: int(args.managerUserId),
  });
  const [filterCounts, stageCounts] = await Promise.all([
    unwrapData(getSalesLeadFilterCounts({ ...filters, stageOptionId: int(args.stageOptionId) })),
    unwrapData(getSalesLeadStageCounts(filters)),
  ]);
  return JSON.stringify({
    filterCounts: filterCounts ?? null,
    stageCounts: stageCounts
      ? {
          total: stageCounts.total,
          counts: stageCounts.counts.map((item) => ({
            stageOptionId: item.stageOptionId,
            name: item.name,
            count: item.count,
          })),
        }
      : null,
  });
}

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

async function readCalendar(args: Record<string, unknown>): Promise<string> {
  if (!isDate(args.from) || !isDate(args.to)) {
    return 'from·to 는 YYYY-MM-DD 로 주세요(당일 포함, 62일까지).';
  }
  const params: GetSalesBoardCalendarParams = {
    ...boardFilters(args),
    from: args.from,
    to: args.to,
  };
  const calendar = await unwrapData(getSalesBoardCalendar(params));
  const notes = calendar?.notes ?? [];
  const periods = calendar?.advertisementPeriods ?? [];
  return fitList(notes, (shown, cut) => ({
    from: args.from,
    to: args.to,
    noteCount: notes.length,
    ...cut,
    notes: shown.map((note) =>
      dropEmpty({
        id: note.id,
        type: note.type,
        date: note.date,
        content: clipText(note.content, 150),
        fromStage: note.fromStage,
        toStage: note.toStage,
        overdue: note.overdue || undefined,
        salesLeadId: note.card.id,
        company: note.card.companyName,
        name: note.card.name,
        stage: note.card.stage.name,
      }),
    ),
    advertisementPeriods: periods.slice(0, 30).map((period) =>
      dropEmpty({
        contractId: period.contractId,
        productName: period.productName,
        contractName: period.contractName,
        recruitmentTitle: period.recruitmentTitle,
        contractStatus: period.contractStatus,
        startDate: period.startDate,
        endDate: period.endDate,
        salesLeadId: period.card.id,
        company: period.card.companyName,
      }),
    ),
  }));
}

async function unlinkedMembers(args: Record<string, unknown>): Promise<string> {
  const page = int(args.page) ?? 1;
  const data = await unwrapData(
    listUnlinkedCompanyMembers({
      keyword: text(args.keyword),
      page,
      size: Math.min(int(args.size) ?? 20, MAX_PAGE_SIZE),
    }),
  );
  return fitList(data?.items ?? [], (members, cut) => ({
    total: data?.pageInfo.totalElements ?? 0,
    page,
    totalPages: data?.pageInfo.totalPages ?? 0,
    ...cut,
    items: members.map((member) =>
      dropEmpty({
        userId: member.userId,
        organizationName: member.organizationName,
        managerName: member.managerName,
        managerTitle: member.managerTitle,
        email: member.notificationEmail ?? member.email,
        joinedAt: member.joinedAt,
        similarSalesLeadId: member.similarSalesLeadId,
      }),
    ),
  }));
}

/**
 * 옵션을 바꾼 뒤 화면 캐시를 다시 읽는다. 설정 모달의 변경(`useSalesOptionMutation`)과 같다 — 옵션 목록은 성공·실패와
 * 상관없이 다시 읽고 기다린다(다른 사람이 그사이 바꿨을 수 있다). 리드·보드는 성공했을 때만, 기다리지 않는다. 보드 칸이
 * 단계 옵션이고 행·카드가 옵션 이름을 함께 받아서, 열려 있는 보드·목록·상세가 바로 새 이름과 순서로 바뀐다.
 */
async function writeOptions(context: ToolContext, write: () => Promise<string>): Promise<string> {
  let succeeded = false;
  try {
    const result = await write();
    succeeded = true;
    return result;
  } finally {
    if (succeeded) {
      void context.queryClient.invalidateQueries({ queryKey: SALES_LEADS_QUERY_KEY });
    }
    await context.queryClient.invalidateQueries({ queryKey: SALES_OPTIONS_QUERY_KEY });
  }
}

/** 지금 옵션 목록(지우지 않은 것, 도구가 다루는 종류만). */
async function currentOptions(): Promise<SalesOption[]> {
  return ((await unwrapData(listSalesOptions()))?.items ?? []).filter((option) =>
    SALES_OPTION_KINDS.includes(option.kind),
  );
}

/** 한 종류의 지금 순서를 `id 이름` 줄로. 실패한 순서 바꾸기 뒤에 모델이 다시 맞추게 붙인다. */
const orderText = (options: readonly SalesOption[], kind: SalesOptionKind) =>
  salesOptionsOfKind(options, kind)
    .map((option) => `${option.id} ${option.name}`)
    .join(', ');

/** 고칠 옵션. 없거나 지운 옵션이면 그렇다고 적은 글. */
async function findOption(salesOptionId: number | undefined): Promise<SalesOption | string> {
  if (!salesOptionId) {
    return 'salesOptionId 가 올바르지 않습니다.';
  }
  const option = (await currentOptions()).find((item) => item.id === salesOptionId);
  return option ?? `세일즈 옵션 ${salesOptionId} 를 찾지 못했습니다. 이미 지웠을 수 있습니다.`;
}

async function createOption(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const kind = oneOf(args.kind, SALES_OPTION_KINDS);
  const name = text(args.name);
  if (!kind || !name) {
    return `kind(${SALES_OPTION_KINDS.join('|')})와 name 을 주세요.`;
  }
  return writeOptions(context, async () => {
    const option = await unwrapData(createSalesOption({ kind, name }));
    return `${OPTION_KIND_LABELS[kind]} 옵션 「${option?.name ?? name}」(id ${option?.id ?? '?'})을 더했습니다. 맨 뒤에 붙었습니다.`;
  });
}

async function renameOption(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const name = text(args.name);
  const option = await findOption(int(args.salesOptionId));
  if (typeof option === 'string') {
    return option;
  }
  if (!name) {
    return 'name 을 주세요.';
  }
  return writeOptions(context, async () => {
    const renamed = await unwrapData(updateSalesOption(option.id, { name }));
    return `${OPTION_KIND_LABELS[option.kind]} 옵션 ${option.id} 의 이름을 「${option.name}」에서 「${renamed?.name ?? name}」(으)로 바꿨습니다. 이 옵션을 고른 행·메모 ${option.usageCount}건은 새 이름으로 보입니다.`;
  });
}

async function reorderOptions(
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<string> {
  const kind = oneOf(args.kind, SALES_OPTION_KINDS);
  const ids = Array.isArray(args.salesOptionIds) ? args.salesOptionIds.map(int) : [];
  if (!kind || ids.length === 0 || ids.some((id) => id === undefined)) {
    return 'kind 와 salesOptionIds(그 종류의 지우지 않은 옵션 id 전부를 새 순서로)를 주세요.';
  }
  try {
    return await writeOptions(context, async () => {
      const result = await unwrapData(
        replaceSalesOptionOrder({ kind, salesOptionIds: ids as number[] }),
      );
      return `${OPTION_KIND_LABELS[kind]} 순서를 바꿨습니다: ${orderText(result?.items ?? [], kind)}`;
    });
  } catch (error) {
    return `${failureText(error)}\n지금 ${OPTION_KIND_LABELS[kind]} 순서: ${orderText(await currentOptions(), kind)}`;
  }
}

async function deleteOption(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const option = await findOption(int(args.salesOptionId));
  if (typeof option === 'string') {
    return option;
  }
  const label = `${OPTION_KIND_LABELS[option.kind]} 옵션 「${option.name}」(id ${option.id})`;
  try {
    return await writeOptions(context, async () => {
      await deleteSalesOption(option.id);
      return `${label}을 지웠습니다.`;
    });
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) {
      const usage = (await currentOptions()).find((item) => item.id === option.id)?.usageCount;
      return `${failureText(error)}\n${label}을 고른 행·메모가 ${usage ?? option.usageCount}건 있습니다. 먼저 그 행을 다른 옵션으로 옮긴 뒤 지웁니다.`;
    }
    throw error;
  }
}

/**
 * 리드·고객사를 바꾼 뒤 화면 캐시를 다시 읽는다. 리드 화면의 변경(`useSalesLeadMutation`)과 같은 키라 목록·숫자·보드·
 * 캘린더·상세가 함께 다시 읽힌다. `deletedIds` 의 상세는 다시 읽지 않는다 — 열린 상세 모달이 404 를 되풀이한다
 * (`useDeleteSalesLeads`).
 */
function refreshLeads(context: ToolContext, deletedIds: readonly number[] = []) {
  return context.queryClient.invalidateQueries({
    queryKey: SALES_LEADS_QUERY_KEY,
    predicate: (query) =>
      !(query.queryKey[2] === 'detail' && deletedIds.includes(query.queryKey[3] as number)),
  });
}

/** 리드를 쓰는 동작. 성공하든 실패하든 끝나면 캐시를 다시 읽는다(여러 건은 앞의 것이 이미 바뀌었을 수 있다). */
async function writeLeads(context: ToolContext, write: () => Promise<string>): Promise<string> {
  try {
    return await write();
  } finally {
    await refreshLeads(context);
  }
}

const leadLabel = (lead: { id: number; companyName: string; name?: string | null }) =>
  `${lead.id} 「${[lead.companyName, lead.name].filter(Boolean).join(' ')}」`;

/** 글 칸(옵션 id 포함). 추가 연락수단은 따로 받는다. 구분·단계는 수정(PUT)이 받지 않아 다른 도구로 바꾼다. */
const UPDATABLE_TEXT_KEYS: readonly SalesLeadTextKey[] = [
  'companyName',
  'name',
  'title',
  'email',
  'phone',
  'sourceOptionId',
  'categoryOptionId',
  'websiteUrl',
  'businessNumber',
  'managerUserId',
  'memo',
];
const OPTION_ID_KEYS: readonly string[] = ['sourceOptionId', 'categoryOptionId', 'managerUserId'];

/**
 * 모델이 넘긴 칸을 폼 값(`SalesLeadFormValues`) 모양으로. 폼과 같은 요청 규칙(`toRequest`·`toReplaceRequest`)을 쓰려고
 * 글자로 바꾼다. `null`·빼기는 "넘기지 않음"(그대로), 빈 글자는 "비움"이다. 맞지 않는 칸·값은 `rejected` 에 적는다.
 */
function formFields(raw: unknown): {
  values: Partial<SalesLeadFormValues>;
  rejected: string[];
} {
  const source = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const values: Partial<SalesLeadFormValues> = {};
  const rejected: string[] = [];
  for (const [key, value] of Object.entries(source)) {
    if (value === null || value === undefined) {
      continue;
    }
    if (key === 'additionalContacts') {
      if (!Array.isArray(value)) {
        rejected.push('additionalContacts: 배열이 아님');
        continue;
      }
      const lines = value.map((line) => {
        const { channelOptionId, value: contact } = (line ?? {}) as Record<string, unknown>;
        return {
          channelOptionId: int(channelOptionId) ? String(channelOptionId) : '',
          value: typeof contact === 'string' ? contact : '',
        };
      });
      const kept = lines.filter((line) => line.channelOptionId && line.value.trim());
      if (kept.length < lines.length) {
        rejected.push(
          `additionalContacts: 종류(channelOptionId)나 값이 빈 줄 ${lines.length - kept.length}개는 빼고 보냄`,
        );
      }
      if (kept.length > MAX_ADDITIONAL_CONTACTS) {
        rejected.push(`additionalContacts: ${MAX_ADDITIONAL_CONTACTS}줄까지만 둘 수 있음`);
        continue;
      }
      values.additionalContacts = kept;
      continue;
    }
    if (!UPDATABLE_TEXT_KEYS.includes(key as SalesLeadTextKey)) {
      rejected.push(`${key}: 바꿀 수 없는 칸`);
      continue;
    }
    const field = key as SalesLeadTextKey;
    const textValue =
      typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : null;
    if (
      textValue === null ||
      (OPTION_ID_KEYS.includes(field) && textValue && !/^\d+$/.test(textValue))
    ) {
      rejected.push(`${key}=${JSON.stringify(value)}: 값이 맞지 않음`);
      continue;
    }
    values[field] = textValue;
  }
  return { values, rejected };
}

/** 같은 사람 규칙의 이메일 키. 앞뒤 공백과 대소문자를 가리지 않는다. */
const emailKey = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();

/**
 * 같은 사람으로 보이는 행(리드와 고객사 모두). 서버의 같은 사람 규칙(LC-3707)과 같다 — 이메일이 같거나, 법인 표기·공백을
 * 뺀 회사명과 이름(앞뒤 공백·대소문자 무시)이 같다. 서버는 추가에서 중복을 막지 않아 FE 가 목록을 찾아 본다.
 */
async function samePeople(values: SalesLeadFormValues): Promise<AdminSalesLeadSummaryResponse[]> {
  const company = normalizeCompanyName(values.companyName);
  const person = values.name.trim().toLowerCase();
  const email = emailKey(values.email);
  const keywords = [companySearchKeyword(values.companyName), email].filter(Boolean);
  const pages = await Promise.all(
    keywords.map((keyword) => unwrapData(listSalesLeads({ keyword, size: MAX_PAGE_SIZE }))),
  );
  const found = new Map<number, AdminSalesLeadSummaryResponse>();
  for (const row of pages.flatMap((page) => page?.items ?? [])) {
    const sameEmail = email !== '' && emailKey(row.email) === email;
    const sameName =
      normalizeCompanyName(row.companyName) === company &&
      person !== '' &&
      (row.name ?? '').trim().toLowerCase() === person;
    if (sameEmail || sameName) {
      found.set(row.id, row);
    }
  }
  return [...found.values()];
}

const EMPTY_FORM: SalesLeadFormValues = {
  kind: 'LEAD',
  companyName: '',
  name: '',
  title: '',
  email: '',
  phone: '',
  additionalContacts: [],
  sourceOptionId: '',
  categoryOptionId: '',
  websiteUrl: '',
  businessNumber: '',
  stageOptionId: '',
  managerUserId: '',
  memo: '',
};

/** 추가. 리드 단계는 받지 않는다 — 서버가 고정 첫 단계로 둔다. 단계는 `change_sales_lead_stages` 로 바꾼다. */
async function createLead(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const { kind, allowDuplicate, ...fields } = args;
  const { values, rejected } = formFields(fields);
  const form: SalesLeadFormValues = {
    ...EMPTY_FORM,
    ...values,
    kind: oneOf(kind, ['LEAD', 'CUSTOMER'] as const) ?? 'LEAD',
  };
  const notes = rejected.map((reason) => `- ${reason}`);
  if (!form.companyName.trim() || !form.name.trim()) {
    return ['companyName 과 name 은 비울 수 없습니다.', ...notes].join('\n');
  }
  if (allowDuplicate !== true) {
    const same = await samePeople(form);
    if (same.length > 0) {
      return [
        '같은 사람으로 보이는 행이 있어 만들지 않았습니다(이메일이 같거나 회사명·이름이 같음):',
        ...same.map((row) => `- ${leadLabel(row)} ${row.kind === 'CUSTOMER' ? '고객사' : '리드'}`),
        '그 행을 고치려면 update_sales_lead 를 쓴다. 그래도 따로 만들려면 사용자에게 확인한 뒤 allowDuplicate=true 로 다시 부른다.',
      ].join('\n');
    }
  }
  return writeLeads(context, async () => {
    const lead = await unwrapData(createSalesLead(toRequest(form)));
    return [
      `${lead?.kind === 'CUSTOMER' ? '고객사' : '리드'} ${lead ? leadLabel(lead) : ''}를 만들었습니다.`,
      ...(notes.length > 0 ? ['넣지 않은 값:', ...notes] : []),
    ].join('\n');
  });
}

/** 결과 글에 쓰는 값. 추가 연락수단은 `종류 id:값` 줄을 쉼표로. */
const valueText = (values: SalesLeadFormValues, key: keyof SalesLeadFormValues) => {
  const value = values[key];
  return Array.isArray(value)
    ? value.map((line) => `${line.channelOptionId}:${line.value}`).join(', ') || '(없음)'
    : value || '(없음)';
};

/**
 * 수정. PUT 이 통째로 바꾸므로 서버에서 지금 상세를 새로 읽어 폼 값으로 바꾸고(`valuesFrom`), 넘긴 칸만 바꿔 폼과 같은
 * 규칙(`toReplaceRequest`)으로 보낸다. 넘기지 않은 칸(추가 연락수단·카테고리 포함)은 지금 값 그대로 간다.
 */
async function updateLead(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  if (!salesLeadId) {
    return 'salesLeadId 가 올바르지 않습니다.';
  }
  const { values, rejected } = formFields(args.fields);
  const notes = rejected.map((reason) => `- ${reason}`);
  if (Object.keys(values).length === 0) {
    return [
      `바꿀 칸이 없습니다. 바꿀 수 있는 칸: ${[...UPDATABLE_TEXT_KEYS, 'additionalContacts'].join(', ')}. 구분은 change_sales_lead_kind 로 바꾼다.`,
      ...notes,
    ].join('\n');
  }
  if (values.companyName === '') {
    return '회사명은 비울 수 없습니다.';
  }
  const lead = await unwrapData(getSalesLead(salesLeadId));
  if (!lead) {
    return `리드·고객사 ${salesLeadId} 를 찾지 못했습니다.`;
  }
  const before = valuesFrom(lead);
  const after: SalesLeadFormValues = { ...before, ...values };
  const changed = (Object.keys(values) as (keyof SalesLeadFormValues)[]).filter(
    (key) => valueText(before, key) !== valueText(after, key),
  );
  if (changed.length === 0) {
    return [
      `리드·고객사 ${leadLabel(lead)}: 넘긴 값이 지금 값과 같아 보내지 않았습니다.`,
      ...notes,
    ].join('\n');
  }
  return writeLeads(context, async () => {
    await unwrapData(replaceSalesLead(salesLeadId, toReplaceRequest(after)));
    return [
      `리드·고객사 ${leadLabel(lead)} 를 고쳤습니다.`,
      ...changed.map(
        (key) => `- ${String(key)}: ${valueText(before, key)} → ${valueText(after, key)}`,
      ),
      '넘기지 않은 칸은 지금 값 그대로 보냈습니다.',
      ...(notes.length > 0 ? ['넣지 않은 값:', ...notes] : []),
    ].join('\n');
  });
}

async function changeKind(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  const kind = oneOf(args.kind, ['LEAD', 'CUSTOMER'] as const);
  if (!salesLeadId || !kind) {
    return 'salesLeadId 와 kind(LEAD|CUSTOMER)를 주세요.';
  }
  return writeLeads(context, async () => {
    const lead = await unwrapData(changeSalesLeadKind(salesLeadId, { kind }));
    return `리드·고객사 ${lead ? leadLabel(lead) : salesLeadId} 를 ${kind === 'CUSTOMER' ? '고객사' : '리드'}로 바꿨습니다. 단계·메모·회원 연결은 그대로입니다.`;
  });
}

/** 여러 건 삭제 한 번에 보낼 수 있는 행 수(서버 한도, 한 트랜잭션). */
const MAX_DELETES = 500;

async function deleteLeads(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const ids = [
    ...new Set((Array.isArray(args.salesLeadIds) ? args.salesLeadIds : []).map(int)),
  ].filter((id): id is number => id !== undefined);
  if (ids.length === 0) {
    return 'salesLeadIds 를 주세요.';
  }
  if (ids.length > MAX_DELETES) {
    return `한 번에 ${MAX_DELETES}건까지 지웁니다. 나눠서 부르세요.`;
  }
  const result = await unwrapData(deleteSalesLeads({ salesLeadIds: ids }));
  await refreshLeads(context, ids);
  return `리드·고객사 ${result?.deletedCount ?? 0}건을 지웠습니다. 없거나 이미 지운 ${result?.skippedCount ?? 0}건은 건너뛰었습니다. 지운 행의 회원 연결도 끊겼습니다.`;
}

/** 리드 표 열 정의(`GET /sales-board/table`). 열의 값은 행마다 `customFields` 에 열 id 를 키로 있다. */
async function tableProperties(): Promise<SalesTableProperty[]> {
  return (await unwrapData(getSalesBoardTable()))?.properties ?? [];
}

async function readTableColumns(): Promise<string> {
  const properties = await tableProperties();
  return JSON.stringify({
    columns: properties.map((property) =>
      dropEmpty({
        id: property.id,
        name: property.name,
        type: property.type,
        options:
          property.options.length > 0
            ? property.options.map((option) => ({ id: option.id, name: option.name }))
            : undefined,
      }),
    ),
  });
}

/** 열 id 나 이름으로 리드 표 열을 찾는다. 없으면 있는 열을 적은 글. */
function findProperty(properties: SalesTableProperty[], key: unknown): SalesTableProperty | string {
  const wanted = text(key);
  if (!wanted) {
    return 'property(리드 표 열 id 나 이름, get_sales_table_columns)를 주세요.';
  }
  return (
    properties.find((property) => property.id === wanted) ??
    properties.find((property) => property.name === wanted) ??
    `리드 표에 「${wanted}」 열이 없습니다. 있는 열: ${properties.map((property) => `${property.id} ${property.name}`).join(', ') || '없음'}`
  );
}

/** 선택지 id 나 이름(하나 또는 목록)을 그 열의 선택지 id 로. 없는 선택지가 있으면 있는 선택지를 적은 글. */
function optionIdsOf(property: SalesTableProperty, raw: unknown): string[] | string {
  const wanted = (Array.isArray(raw) ? raw : [raw]).flatMap((item) => text(item) ?? []);
  const ids: string[] = [];
  const missing: string[] = [];
  for (const name of wanted) {
    const option =
      property.options.find((item) => item.id === name) ??
      property.options.find((item) => item.name === name);
    if (option) ids.push(option.id);
    else missing.push(name);
  }
  if (missing.length > 0) {
    return `「${property.name}」 열에 없는 선택지: ${missing.join(', ')}. 있는 선택지: ${property.options.map((option) => `${option.id} ${option.name}`).join(', ') || '없음'}`;
  }
  return [...new Set(ids)];
}

/** 선택지 id 목록을 이름으로. 결과 글에 쓴다. */
const optionNames = (property: SalesTableProperty, ids: readonly string[]) =>
  ids.map((id) => property.options.find((option) => option.id === id)?.name ?? id);

/** 행의 열 값을 모델에게 보일 모양으로. 선택 열은 선택지 이름이다. */
function shownValue(property: SalesTableProperty, value: CellValue): unknown {
  if (value === null) return undefined;
  if (Array.isArray(value)) return optionNames(property, value);
  return property.type === 'SELECT' && typeof value === 'string'
    ? optionNames(property, [value])[0]
    : value;
}

/** 첫 연락 수단 옵션 id 나 이름이 카드에 맞는지. */
const sourceMatches = (card: AdminSalesBoardCardResponse, wanted: string) =>
  card.source != null && (String(card.source.id) === wanted || card.source.name === wanted);

/**
 * 보드 카드를 첫 연락 수단·리드 표 열 값으로 거른다. 보드 필터(구분·단계·카테고리·담당자·검색어)는 서버가 걸고, 첫 연락 수단과
 * 열 값은 카드의 `source`·`customFields` 로 브라우저에서 건다. 선택 열은 선택지 중 하나라도 가지면 맞다(다중 선택 포함).
 * 다른 타입의 열은 값이 넘긴 글자와 같으면 맞다. `empty=true` 면 그 열이 빈 행이다.
 *
 * 바로 여러 건 바꾸기에 넘길 수 있게 맞는 행 id 를 500건까지 모두 싣고, 행 요약은 상한에 맞춰 줄인다.
 */
async function filterLeads(args: Record<string, unknown>): Promise<string> {
  const source = args.source == null ? undefined : String(args.source).trim() || undefined;
  const [board, properties] = await Promise.all([
    unwrapData(getSalesBoard(boardFilters({ ...args, sourceOptionId: undefined }))),
    args.property == null ? Promise.resolve([]) : tableProperties(),
  ]);
  let property: SalesTableProperty | undefined;
  let wanted: string[] = [];
  if (args.property != null) {
    const found = findProperty(properties, args.property);
    if (typeof found === 'string') return found;
    property = found;
    if (args.empty !== true) {
      if (property.type === 'SELECT' || property.type === 'MULTI_SELECT') {
        const ids = optionIdsOf(property, args.values);
        if (typeof ids === 'string') return ids;
        wanted = ids;
      } else {
        wanted = (Array.isArray(args.values) ? args.values : [args.values]).flatMap((item) =>
          item == null ? [] : [String(item).trim()],
        );
      }
      if (wanted.length === 0) {
        return 'values(맞출 선택지 id·이름이나 값)를 주거나, 빈 행을 찾으려면 empty=true 를 주세요.';
      }
    }
  }
  const cards = (board?.cards ?? []).filter((card) => {
    if (source && !sourceMatches(card, source)) return false;
    if (!property) return true;
    const value = customValue(property, card.customFields[property.id]);
    if (args.empty === true) return value === null;
    if (Array.isArray(value)) return value.some((id) => wanted.includes(id));
    return value !== null && wanted.includes(String(value));
  });
  const ids = cards.map((card) => card.id);
  return fitList(cards, (shown, cut) => ({
    boardTotal: board?.total ?? 0,
    matched: cards.length,
    salesLeadIds: ids.slice(0, MAX_SALES_LEADS_PER_BULK),
    ...(ids.length > MAX_SALES_LEADS_PER_BULK
      ? { salesLeadIdsNote: `맞는 행이 ${MAX_SALES_LEADS_PER_BULK}건을 넘어 앞의 것만 실었습니다.` }
      : {}),
    ...cut,
    items: shown.map((card) =>
      dropEmpty({
        id: card.id,
        kind: card.kind,
        company: card.companyName,
        name: card.name,
        stage: card.stage.name,
        source: optionName(card.source),
        ...(property
          ? {
              [property.name]: shownValue(
                property,
                customValue(property, card.customFields[property.id]),
              ),
            }
          : {}),
      }),
    ),
  }));
}

/** 여러 건 바꾸기의 행 id. 없거나 한도를 넘으면 그렇다고 적은 글. */
function bulkIds(raw: unknown): number[] | string {
  const ids = [...new Set((Array.isArray(raw) ? raw : []).map(int))].filter(
    (id): id is number => id !== undefined,
  );
  if (ids.length === 0) {
    return 'salesLeadIds 를 주세요.';
  }
  if (ids.length > MAX_SALES_LEADS_PER_BULK) {
    return `한 번에 ${MAX_SALES_LEADS_PER_BULK}건까지 바꿉니다(지금 ${ids.length}건). 나눠서 부르세요.`;
  }
  return ids;
}

/** 실패 이유를 적는 최대 행 수. 실패 id 는 모두 적는다. */
const MAX_FAILURE_REASONS = 20;

/** 여러 건 바꾸기의 결과 글. 한 일(`done`), 성공·실패 건수, 실패 id 전부, 앞의 실패 이유. */
function bulkResultText(done: string, result: SalesLeadBulkResult): string {
  const { failed } = result;
  return [
    `${done}: 성공 ${result.succeeded}건, 실패 ${failed.length}건.`,
    ...(failed.length > 0
      ? [
          `실패 id: ${failed.map((item) => item.salesLeadId).join(', ')}`,
          ...failed
            .slice(0, MAX_FAILURE_REASONS)
            .map((item) => `- ${item.salesLeadId}: ${item.message}`),
        ]
      : []),
  ].join('\n');
}

async function changeStages(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const ids = bulkIds(args.salesLeadIds);
  if (typeof ids === 'string') {
    return ids;
  }
  const stageOptionId = int(args.stageOptionId);
  if (!stageOptionId) {
    return 'stageOptionId(리드 단계 옵션 id, list_sales_options 의 STAGE)를 주세요.';
  }
  const options = await currentOptions();
  const stage = options.find((option) => option.kind === 'STAGE' && option.id === stageOptionId);
  if (!stage) {
    return `리드 단계 옵션 ${stageOptionId} 가 없습니다. 지금 단계: ${orderText(options, 'STAGE')}`;
  }
  const content = text(args.content);
  return writeLeads(context, async () =>
    bulkResultText(
      `리드·고객사 ${ids.length}건의 단계를 「${stage.name}」(으)로 바꾸기(바꾼 행마다 상태변경 메모가 남음)`,
      await changeSalesLeadsOneByOne(ids, (salesLeadId) =>
        unwrapData(changeSalesLeadStage(salesLeadId, { stageOptionId, content })),
      ),
    ),
  );
}

/** 모델이 넘긴 값을 열 타입의 값으로. `null`·빼기는 비움이다. 맞지 않으면 `error`. */
function propertyValue(
  property: SalesTableProperty,
  raw: unknown,
): { value: CellValue } | { error: string } {
  if (raw === null || raw === undefined) {
    return { value: null };
  }
  const wrong = {
    error: `「${property.name}」(${property.type}) 열에 맞지 않는 값: ${JSON.stringify(raw)}`,
  };
  switch (property.type) {
    case 'SELECT':
    case 'MULTI_SELECT': {
      if (property.type === 'SELECT' && Array.isArray(raw) && raw.length > 1) {
        return { error: `「${property.name}」 열은 선택지 하나만 넣습니다.` };
      }
      const ids = optionIdsOf(property, raw);
      if (typeof ids === 'string') return { error: ids };
      if (ids.length === 0) return { value: null };
      return { value: property.type === 'SELECT' ? ids[0]! : ids };
    }
    case 'NUMBER':
      return typeof raw === 'number' && Number.isFinite(raw) ? { value: raw } : wrong;
    case 'CHECKBOX':
      return typeof raw === 'boolean' ? { value: raw } : wrong;
    case 'DATE':
      return isDate(raw) ? { value: raw } : wrong;
    default:
      return typeof raw === 'string' ? { value: raw.trim() || null } : wrong;
  }
}

/**
 * 여러 행의 리드 표 열 값 하나를 바꾼다. `set` 은 넘긴 값으로 바꾸고(`null` 은 비움), 다중 선택 열의 `add`·`remove` 는 행마다
 * 지금 값을 상세에서 읽어 선택지를 더하거나 뺀다 — 값 합치기(`PATCH .../custom-fields`)는 열 하나를 통째로 바꿔서다.
 */
async function updateCustomFields(
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<string> {
  const ids = bulkIds(args.salesLeadIds);
  if (typeof ids === 'string') {
    return ids;
  }
  const property = findProperty(await tableProperties(), args.property);
  if (typeof property === 'string') {
    return property;
  }
  const mode = oneOf(args.mode, ['set', 'add', 'remove'] as const) ?? 'set';
  if (mode !== 'set' && property.type !== 'MULTI_SELECT') {
    return 'mode add·remove 는 다중 선택 열에만 씁니다. 다른 열은 set 으로 값을 넘깁니다.';
  }
  const parsed = propertyValue(property, args.value);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { value } = parsed;
  if (mode !== 'set' && !Array.isArray(value)) {
    return 'add·remove 는 value 에 더하거나 뺄 선택지(id 나 이름)를 주세요.';
  }
  const picked = Array.isArray(value) ? value : [];
  const save = async (salesLeadId: number) => {
    if (mode === 'set') {
      return patchCustomFields(salesLeadId, { [property.id]: value });
    }
    const lead = await unwrapData(getSalesLead(salesLeadId));
    if (!lead) throw new Error('리드·고객사를 찾을 수 없습니다.');
    const current = customValue(
      property,
      (lead.customFields as Record<string, unknown>)[property.id],
    );
    const before = Array.isArray(current) ? current : [];
    const next =
      mode === 'add'
        ? [...new Set([...before, ...picked])]
        : before.filter((id) => !picked.includes(id));
    return patchCustomFields(salesLeadId, { [property.id]: next.length > 0 ? next : null });
  };
  const shown = JSON.stringify(shownValue(property, value) ?? null);
  const done =
    mode === 'add'
      ? `리드·고객사 ${ids.length}건의 「${property.name}」 열에 ${shown} 더하기`
      : mode === 'remove'
        ? `리드·고객사 ${ids.length}건의 「${property.name}」 열에서 ${shown} 빼기`
        : value === null
          ? `리드·고객사 ${ids.length}건의 「${property.name}」 열 비우기`
          : `리드·고객사 ${ids.length}건의 「${property.name}」 열을 ${shown}(으)로 바꾸기`;
  return writeLeads(context, async () =>
    bulkResultText(done, await changeSalesLeadsOneByOne(ids, save)),
  );
}

const NOTE_TYPE_LABELS: Record<string, string> = {
  RECORD: '기록',
  SCHEDULED: '예정',
  STAGE_CHANGE: '상태변경',
};

/** id 목록(메모 채널 옵션, 회원). 넘기지 않았으면(`null` 포함) `undefined`. 양의 정수가 아닌 값은 뺀다. */
const idList = (value: unknown) =>
  Array.isArray(value) ? value.map(int).filter((id): id is number => id !== undefined) : undefined;

/** 메모 추가. 기록(`RECORD`)은 날짜를 비우면 오늘, 예정(`SCHEDULED`)은 날짜가 꼭 있어야 한다(서버 규칙). */
async function addNote(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  const type = oneOf(args.type, ['RECORD', 'SCHEDULED'] as const);
  const content = text(args.content);
  const date = text(args.date);
  if (!salesLeadId || !type || !content) {
    return 'salesLeadId, type(RECORD|SCHEDULED), content 를 주세요.';
  }
  if ((type === 'SCHEDULED' && !date) || (date && !isDate(date))) {
    return '날짜는 YYYY-MM-DD 로 주세요. 예정 메모는 날짜가 꼭 있어야 합니다.';
  }
  return writeLeads(context, async () => {
    const note = await unwrapData(
      createSalesLeadTimelineNote(salesLeadId, {
        type,
        date,
        channelOptionIds: idList(args.channelOptionIds) ?? [],
        content,
      }),
    );
    return `리드·고객사 ${salesLeadId} 에 ${NOTE_TYPE_LABELS[type]} 메모(id ${note?.id ?? '?'}, ${note?.date ?? date ?? '오늘'})를 남겼습니다.`;
  });
}

/**
 * 메모 수정. 서버는 날짜·채널·내용을 통째로 바꾸고 구분은 원래 값을 받는다. 그래서 지금 메모를 상세에서 읽어 넘긴 것만
 * 바꿔 보낸다.
 */
async function updateNote(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  const noteId = int(args.noteId);
  if (!salesLeadId || !noteId) {
    return 'salesLeadId 와 noteId 를 주세요.';
  }
  const date = text(args.date);
  if (date && !isDate(date)) {
    return '날짜는 YYYY-MM-DD 로 주세요.';
  }
  const lead = await unwrapData(getSalesLead(salesLeadId));
  const note = lead?.timelineNotes.find((item) => item.id === noteId);
  if (!note) {
    return `리드·고객사 ${salesLeadId} 에 메모 ${noteId} 가 없습니다.`;
  }
  const content = typeof args.content === 'string' ? args.content.trim() : (note.content ?? '');
  return writeLeads(context, async () => {
    await unwrapData(
      replaceSalesLeadTimelineNote(salesLeadId, noteId, {
        type: note.type,
        date: date ?? note.date,
        channelOptionIds:
          idList(args.channelOptionIds) ?? (note.channels ?? []).map((channel) => channel.id),
        content: content || undefined,
      }),
    );
    return `리드·고객사 ${salesLeadId} 의 ${NOTE_TYPE_LABELS[note.type] ?? note.type} 메모 ${noteId} 를 고쳤습니다. 넘기지 않은 날짜·채널·내용은 그대로입니다.`;
  });
}

async function deleteNote(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  const noteId = int(args.noteId);
  if (!salesLeadId || !noteId) {
    return 'salesLeadId 와 noteId 를 주세요.';
  }
  return writeLeads(context, async () => {
    await deleteSalesLeadTimelineNote(salesLeadId, noteId);
    return `리드·고객사 ${salesLeadId} 의 메모 ${noteId} 를 지웠습니다.`;
  });
}

async function linkMember(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  const userId = int(args.userId);
  if (!salesLeadId || !userId) {
    return 'salesLeadId 와 userId 를 주세요.';
  }
  return writeLeads(context, async () => {
    const lead = await unwrapData(linkSalesLeadMember(salesLeadId, { userId }));
    const who = [lead?.linkedMember?.organizationName, lead?.linkedMember?.managerName]
      .filter(Boolean)
      .join(' ');
    return `리드·고객사 ${lead ? leadLabel(lead) : salesLeadId} 에 회원 ${userId}${who ? `(${who})` : ''} 를 연결했습니다. 이미 다른 회원이 연결돼 있었으면 바뀌었습니다.`;
  });
}

async function unlinkMember(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const salesLeadId = int(args.salesLeadId);
  if (!salesLeadId) {
    return 'salesLeadId 를 주세요.';
  }
  return writeLeads(context, async () => {
    await unlinkSalesLeadMember(salesLeadId);
    return `리드·고객사 ${salesLeadId} 의 회원 연결을 끊었습니다.`;
  });
}

/** 리드에 없는 비즈니스 회원을 리드로 옮긴다. 고른 회원이거나, `all` 이면 검색어에 맞는 회원 전부다. */
async function importMembers(args: Record<string, unknown>, context: ToolContext): Promise<string> {
  const userIds = idList(args.userIds);
  if (!(userIds && userIds.length > 0) && args.all !== true) {
    return 'userIds 를 주거나, 리드에 없는 회원 전부면 all=true(검색어에 맞는 회원만이면 keyword 도)를 주세요.';
  }
  return writeLeads(context, async () => {
    const result = await addSalesLeadsFromMembers(
      userIds && userIds.length > 0
        ? { userIds }
        : { all: true, keyword: text(args.keyword) ?? '' },
    );
    return `회원 ${result.requested}명 중 새 리드 ${result.createdCount}건을 만들고, 비슷한 기존 행 ${result.linkedCount}건에 연결만 했습니다. 건너뜀 ${result.skippedCount}명(이미 연결됨, 탈퇴, 기업명 없음).`;
  });
}

export async function runSalesTool(
  name: string,
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<string> {
  try {
    switch (name) {
      case 'list_sales_options':
        return await listOptions(args);
      case 'search_sales_leads':
        return await searchLeads(args);
      case 'get_sales_lead':
        return await readLead(args);
      case 'get_sales_board':
        return await readBoard(args);
      case 'count_sales_leads':
        return await countLeads(args);
      case 'get_sales_calendar':
        return await readCalendar(args);
      case 'list_unlinked_sales_members':
        return await unlinkedMembers(args);
      case 'get_sales_table_columns':
        return await readTableColumns();
      case 'filter_sales_leads':
        return await filterLeads(args);
      case 'create_sales_option':
        return await createOption(args, context);
      case 'rename_sales_option':
        return await renameOption(args, context);
      case 'reorder_sales_options':
        return await reorderOptions(args, context);
      case 'delete_sales_option':
        return await deleteOption(args, context);
      case 'create_sales_lead':
        return await createLead(args, context);
      case 'update_sales_lead':
        return await updateLead(args, context);
      case 'change_sales_lead_kind':
        return await changeKind(args, context);
      case 'delete_sales_leads':
        return await deleteLeads(args, context);
      case 'change_sales_lead_stages':
        return await changeStages(args, context);
      case 'update_sales_lead_custom_fields':
        return await updateCustomFields(args, context);
      case 'add_sales_note':
        return await addNote(args, context);
      case 'update_sales_note':
        return await updateNote(args, context);
      case 'delete_sales_note':
        return await deleteNote(args, context);
      case 'link_sales_lead_member':
        return await linkMember(args, context);
      case 'unlink_sales_lead_member':
        return await unlinkMember(args, context);
      case 'import_sales_members':
        return await importMembers(args, context);
      default:
        return `${name} 는 없는 도구입니다.`;
    }
  } catch (error) {
    return failureText(error);
  }
}
