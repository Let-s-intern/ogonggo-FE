import { HttpError } from '@ogonggo/api';
import {
  createSalesOption,
  deleteSalesOption,
  getSalesBoard,
  getSalesBoardCalendar,
  getSalesLead,
  getSalesLeadFilterCounts,
  getSalesLeadStageCounts,
  listGeneralMembers,
  listSalesLeads,
  listSalesOptions,
  listUnlinkedCompanyMembers,
  replaceSalesOptionOrder,
  updateSalesOption,
  type AdminSalesLeadContractResponse,
  type AdminSalesLeadMemberCandidateResponse,
  type AdminSalesOptionRefResponse,
  type GetSalesBoardCalendarParams,
  type GetSalesBoardParams,
  type ListSalesLeadsParams,
} from '@ogonggo/api/src/admin';
import {
  SALES_LEADS_QUERY_KEY,
  SALES_OPTIONS_QUERY_KEY,
} from '@/entities/sales-option/api/useSalesOptionMutations';
import {
  salesOptionsOfKind,
  type SalesOption,
  type SalesOptionKind,
} from '@/entities/sales-option/model/options';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { unwrapData } from '@/shared/api/unwrapData';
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
  'create_sales_option',
  'rename_sales_option',
  'reorder_sales_options',
  'delete_sales_option',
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
    case 'create_sales_option':
      return `세일즈 옵션 추가: ${String(args.name)}`;
    case 'rename_sales_option':
      return `세일즈 옵션 ${String(args.salesOptionId)} 이름 바꾸기: ${String(args.name)}`;
    case 'reorder_sales_options':
      return '세일즈 옵션 순서 바꾸기';
    case 'delete_sales_option':
      return `세일즈 옵션 ${String(args.salesOptionId)} 삭제`;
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
            fixedFirst: option.fixedFirst || undefined,
            usageCount: option.usageCount,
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

const contract = (item: AdminSalesLeadContractResponse) =>
  dropEmpty({
    contractId: item.contractId,
    recruitmentTitle: item.recruitmentTitle,
    status: item.status,
    budgetAmount: item.budgetAmount,
    paymentAmount: item.paymentAmount,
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
      memberCandidates: (lead.memberCandidates ?? []).slice(0, MAX_DETAIL_ITEMS).map(memberCandidate),
      companyCandidates: (lead.companyCandidates ?? [])
        .slice(0, MAX_DETAIL_ITEMS)
        .map(memberCandidate),
      lastContactedDate: lead.lastContactedDate,
      nextScheduled: scheduled(lead.nextScheduledNote),
      activeDealCount: lead.activeDealCount,
      totalPaymentAmount: lead.totalPaymentAmount,
      activeDeals: (lead.activeDeals ?? []).slice(0, MAX_DETAIL_ITEMS).map(contract),
      advertisementContractCount: (lead.advertisementContracts ?? []).length,
      advertisementContracts: (lead.advertisementContracts ?? [])
        .slice(0, MAX_DETAIL_ITEMS)
        .map(contract),
      sameCompanyPeople: (lead.sameCompanyPeople ?? []).slice(0, 20).map((person) =>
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
    unwrapData(
      getSalesLeadFilterCounts({ ...filters, stageOptionId: int(args.stageOptionId) }),
    ),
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

/** 지금 옵션 목록(지우지 않은 것, 모든 종류). */
async function currentOptions(): Promise<SalesOption[]> {
  return (await unwrapData(listSalesOptions()))?.items ?? [];
}

/** 한 종류의 지금 순서를 `id 이름` 줄로. 실패한 순서 바꾸기 뒤에 모델이 다시 맞추게 붙인다. */
const orderText = (options: readonly SalesOption[], kind: SalesOptionKind) =>
  salesOptionsOfKind(options, kind)
    .map((option) => `${option.id} ${option.name}${option.fixedFirst ? '(고정 첫 단계)' : ''}`)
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
    return `${OPTION_KIND_LABELS[option.kind]} 옵션 ${option.id} 의 이름을 「${option.name}」에서 「${renamed?.name ?? name}」(으)로 바꿨습니다. 이 옵션을 고른 행·메모 ${option.usageCount}건은 새 이름으로 보입니다. 옛 상태변경 메모의 단계 이름 글자는 그대로입니다.`;
  });
}

async function reorderOptions(args: Record<string, unknown>, context: ToolContext): Promise<string> {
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
    // 서버는 쓰는 수를 먼저 본다. 고정 첫 단계는 행을 옮겨도 지울 수 없어 옮기라고 하지 않는다.
    if (error instanceof HttpError && error.status === 409 && option.fixedFirst) {
      return `${failureText(error)}\n${label}은 고정 첫 단계라 행을 옮겨도 지울 수 없습니다. 이름은 바꿀 수 있습니다.`;
    }
    if (error instanceof HttpError && error.status === 409) {
      const usage = (await currentOptions()).find((item) => item.id === option.id)?.usageCount;
      return `${failureText(error)}\n${label}을 고른 행·메모가 ${usage ?? option.usageCount}건 있습니다. 먼저 그 행을 다른 옵션으로 옮긴 뒤 지웁니다.`;
    }
    throw error;
  }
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
      case 'create_sales_option':
        return await createOption(args, context);
      case 'rename_sales_option':
        return await renameOption(args, context);
      case 'reorder_sales_options':
        return await reorderOptions(args, context);
      case 'delete_sales_option':
        return await deleteOption(args, context);
      default:
        return `${name} 는 없는 도구입니다.`;
    }
  } catch (error) {
    return failureText(error);
  }
}
