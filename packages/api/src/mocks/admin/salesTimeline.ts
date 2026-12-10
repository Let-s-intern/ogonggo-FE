import { http, HttpResponse, type HttpHandler } from 'msw';
import {
  AdminSalesTimelineNoteResponseType,
  type AdminSalesScheduledNoteResponse,
  type AdminSalesTimelineNoteRequest,
  type AdminSalesTimelineNoteResponse,
} from '../../generated/admin/models';
import { generalMemberName } from './members';
import { ok, serverNull } from './paging';
import { optionRefsInOrder, optionUnavailable, selectableOption } from './salesOptions';

/**
 * 타임라인 메모(`/api/v1/admin/sales-leads/{id}/timeline-notes`, 백엔드 LC-3704, 대상 통합 LC-3705). 리드와 고객사가 한 행이라
 * 메모도 행 id 하나에 붙는다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 *
 * - 메모는 날짜 늦은 순, 같은 날은 나중에 쓴 것부터 준다.
 * - 추가는 기록(`RECORD`)·예정(`SCHEDULED`)만 받는다. 예정은 날짜가 필수이고 기록은 비우면 오늘이다. 내용은 기록·예정에서 필수.
 * - 상태변경(`STAGE_CHANGE`) 메모는 단계를 바꿀 때 서버가 만든다(`appendStageChange`). 직접 추가하면 400 이다.
 * - 딜 변경(`DEAL_CHANGE`, PRD `prd-sales-deal.md` 3장, 백엔드 LC-3721) 메모는 딜을 만들고 고치고 지울 때 딜 목이
 *   만든다(`appendDealChange`). 내용은 딜 이름과 바뀐 칸이다. 직접 추가·수정·삭제는 400 이다.
 * - 채널은 메모 채널 옵션 id 로 받고(`channelOptionIds`), 없거나 지웠거나 다른 종류면 400 `SALES_OPTION_UNAVAILABLE` 이다.
 *   응답 `channels` 는 `{ id, name }` 을 옵션 순서로 준다. 옵션 이름을 바꾸면 메모에도 바뀐 이름이 보인다.
 * - 수정은 날짜·채널·내용을 통째로 바꾸고 구분은 원래 값 그대로 보낸다. 구분을 바꾸려 하면 400 이다.
 * - 삭제는 소프트 삭제이고 반복해도 200 이다. 행을 지워도 메모는 지우지 않는다(메모 채널 쓰는 수에 남는다).
 * - 마지막 컨택일은 구분을 가리지 않고 가장 늦은 메모 날짜, 다음 일정은 오늘 이후(당일 포함) 가장 이른 예정 메모다.
 * - 기록·예정 메모에 그 리드의 딜 하나를 붙일 수 있다(`salesDealId`, 선택, PRD `prd-sales-deal-board.md` 5장). 양수가 아니면
 *   400 `[salesDealId]`(서버의 식별자 칸 공통 검사), 없는 딜이나 다른 리드의 딜이어도 400 `[salesDealId]` 다. 수정에서 키를
 *   빼거나 붙어 있던 딜을 그대로 보내면 그대로 두고, `null` 이면 뗀다. 딜을 지워도 메모의 `salesDealId` 는 남는다.
 * - 딜 변경 메모도 그 딜의 `salesDealId` 를 단다. 딜이 붙은 메모는 붙일 때(딜 변경은 남길 때)의 딜 이름을 `salesDealName` 에
 *   함께 둔다. 딜을 지운 뒤에도 타임라인이 어떤 딜이었는지 보이게 하려는 것이다. 딜이 없으면 둘 다 `null` 이다.
 */

const DEAL_CHANGE = AdminSalesTimelineNoteResponseType.DEAL_CHANGE;

type NoteType = AdminSalesTimelineNoteResponse['type'];

/** 저장소의 메모. 채널은 옵션 id 로 두고 응답을 만들 때 이름을 붙인다. */
interface StoredNote extends Omit<
  AdminSalesTimelineNoteResponse,
  'channels' | 'type' | 'salesDealId' | 'salesDealName'
> {
  type: NoteType;
  salesLeadId: number;
  salesDealId: number | null;
  salesDealName: string | null;
  channelOptionIds: number[];
  deleted: boolean;
}

interface Store {
  notes: StoredNote[];
  nextNoteId: number;
}

let store: Store = { notes: [], nextNoteId: 1 };

/** 딜 id → 그 딜의 리드 id 와 이름(지운 딜이면 `undefined`). 딜 목이 등록한다. 딜 목이 이 파일을 가져오므로 거꾸로 가져오지 않는다. */
type DealLookup = (salesDealId: number) => { salesLeadId: number; name: string } | undefined;
let findDeal: DealLookup = () => undefined;
export function registerDealLookup(lookup: DealLookup) {
  findDeal = lookup;
}

/** 요청 본문. `salesDealId` 는 `null`(떼기)도 온다. 생성 요청 타입은 `null` 을 적지 못한다. */
type NoteRequest = Omit<AdminSalesTimelineNoteRequest, 'salesDealId'> & {
  salesDealId?: number | null;
};

/** 한국 시간 기준 날짜. `offset` 일 뒤(음수는 앞)다. */
export const kstDay = (offset: number): string => {
  const date = new Date(Date.now() + 9 * 3600_000 + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
};
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);
const author = () => ({ userId: 1, name: generalMemberName(1) ?? '관리자' });

const toResponse = ({
  salesLeadId: _salesLeadId,
  channelOptionIds,
  deleted: _deleted,
  ...note
}: StoredNote): AdminSalesTimelineNoteResponse => ({
  ...note,
  salesDealId: serverNull(note.salesDealId),
  salesDealName: serverNull(note.salesDealName),
  channels: optionRefsInOrder(channelOptionIds),
});

const compare = (a: StoredNote, b: StoredNote) => b.date.localeCompare(a.date) || b.id - a.id;

const liveNotesOf = (salesLeadId: number) =>
  store.notes.filter((note) => note.salesLeadId === salesLeadId && !note.deleted).sort(compare);

export const notesOf = (salesLeadId: number): AdminSalesTimelineNoteResponse[] =>
  liveNotesOf(salesLeadId).map(toResponse);

export function lastContactedDateOf(salesLeadId: number): string | undefined {
  return liveNotesOf(salesLeadId)[0]?.date;
}

export function nextScheduledNoteOf(
  salesLeadId: number,
): AdminSalesScheduledNoteResponse | undefined {
  const today = kstDay(0);
  const next = liveNotesOf(salesLeadId)
    .filter((note) => note.type === 'SCHEDULED' && note.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)[0];
  return next ? { id: next.id, date: next.date, content: next.content } : undefined;
}

/** 메모 채널 옵션 하나를 고른 지우지 않은 메모 수. 행을 지운 메모도 센다(서버와 같다). */
export const noteChannelUsageCount = (channelOptionId: number): number =>
  store.notes.filter((note) => !note.deleted && note.channelOptionIds.includes(channelOptionId))
    .length;

type NoteSeed = Pick<AdminSalesTimelineNoteResponse, 'date'> & { type: NoteType } & Partial<
    Pick<AdminSalesTimelineNoteResponse, 'content' | 'fromStage' | 'toStage'>
  > & {
    channelOptionIds?: number[];
    salesDealId?: number | null;
    salesDealName?: string | null;
  };

/** 메모 하나를 저장소에 둔다. 시드와 서버가 직접 만드는 상태변경·구분 바꾸기 메모가 쓴다. */
export function appendNote(salesLeadId: number, seed: NoteSeed): AdminSalesTimelineNoteResponse {
  const at = `${seed.date}T10:00:00`;
  const note: StoredNote = {
    id: store.nextNoteId++,
    salesLeadId,
    salesDealId: seed.salesDealId ?? null,
    salesDealName: seed.salesDealName ?? null,
    type: seed.type,
    date: seed.date,
    channelOptionIds: seed.channelOptionIds ?? [],
    content: seed.content,
    fromStage: seed.fromStage,
    toStage: seed.toStage,
    author: author(),
    registeredAt: at,
    updatedAt: at,
    deleted: false,
  };
  store.notes.push(note);
  return toResponse(note);
}

/** 단계를 바꿀 때 서버가 남기는 오늘 날짜의 상태변경 메모. 단계는 그때 이름 글자로 남는다. */
export function appendStageChange(
  salesLeadId: number,
  fromStage: string,
  toStage: string,
  content?: string,
): void {
  appendNote(salesLeadId, {
    type: 'STAGE_CHANGE',
    date: kstDay(0),
    fromStage,
    toStage,
    content: content?.trim() || undefined,
  });
}

/** 딜을 만들고 고치고 지울 때 딜 목이 남기는 오늘 날짜의 딜 변경 메모. 내용은 딜 이름과 바뀐 칸이고 그 딜을 단다. */
export function appendDealChange(
  salesLeadId: number,
  content: string,
  deal: { id: number; name: string },
): void {
  appendNote(salesLeadId, {
    type: DEAL_CHANGE,
    date: kstDay(0),
    content,
    salesDealId: deal.id,
    salesDealName: deal.name,
  });
}

const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

const REQUEST_TYPES = new Set(['RECORD', 'SCHEDULED', 'STAGE_CHANGE']);

/** 붙일 딜이 이 리드의 지우지 않은 딜인지. 비우면(없음·`null`) 맞다. */
function invalidDeal(salesLeadId: number, salesDealId: number | null | undefined): boolean {
  return salesDealId != null && findDeal(Number(salesDealId))?.salesLeadId !== salesLeadId;
}

/** 붙일 딜의 지금 이름. 비우면 `null`. */
const dealNameOf = (salesDealId: number | null | undefined) =>
  salesDealId == null ? null : (findDeal(Number(salesDealId))?.name ?? null);
const DEAL_MESSAGE = '[salesDealId] 이 리드의 딜이 아닙니다.';

/** 식별자 칸 공통 검사(서버는 Bean Validation). 비우면(없음·`null`) 맞다. */
const POSITIVE_DEAL_MESSAGE = '[salesDealId] 0보다 커야 합니다';
const nonPositiveDeal = (salesDealId: number | null | undefined) =>
  salesDealId != null && !(Number.isInteger(salesDealId) && salesDealId > 0);

function validateCreate(body: NoteRequest): string | undefined {
  if (!REQUEST_TYPES.has(body.type)) return '[type] 고를 수 없는 값입니다.';
  if (body.type === 'STAGE_CHANGE') {
    return '[type] 상태변경 메모는 단계를 바꿔서 만듭니다.';
  }
  if (body.type === 'SCHEDULED' && !body.date) return '[date] 예정은 날짜가 필요합니다.';
  if (!body.content?.trim()) return '[content] 내용을 적어 주세요.';
  return undefined;
}

/** 고른 채널이 모두 지우지 않은 메모 채널 옵션인지. 겹친 id 는 하나로 본다. */
function channelIdsOf(body: NoteRequest): number[] | undefined {
  const ids = [...new Set(body.channelOptionIds ?? [])];
  return ids.every((id) => selectableOption('NOTE_CHANNEL', id)) ? ids : undefined;
}

type Exists = (salesLeadId: number) => boolean;

/** 리드 목이 행이 있는지(지우지 않았는지) 알려 주는 함수를 넘겨 핸들러를 만든다. */
export function timelineNoteHandlers(salesLeadExists: Exists): HttpHandler[] {
  const salesLeadId = (params: Record<string, unknown>) => Number(params.salesLeadId);
  const find = (params: Record<string, unknown>) =>
    store.notes.find(
      (note) => note.salesLeadId === salesLeadId(params) && note.id === Number(params.noteId),
    );
  const leadNotFound = () =>
    HttpResponse.json(
      { status: 404, code: 'SALES_LEAD_NOT_FOUND', message: '리드를 찾을 수 없습니다.' },
      { status: 404 },
    );
  const noteNotFound = () =>
    HttpResponse.json(
      {
        status: 404,
        code: 'SALES_TIMELINE_NOTE_NOT_FOUND',
        message: '타임라인 메모를 찾을 수 없습니다.',
      },
      { status: 404 },
    );

  return [
    http.post(
      '*/api/v1/admin/sales-leads/:salesLeadId/timeline-notes',
      async ({ params, request }) => {
        if (!salesLeadExists(salesLeadId(params))) return leadNotFound();
        const body = (await request.json()) as NoteRequest;
        if (nonPositiveDeal(body.salesDealId)) return badRequest(POSITIVE_DEAL_MESSAGE);
        const error = validateCreate(body);
        if (error) return badRequest(error);
        if (invalidDeal(salesLeadId(params), body.salesDealId)) return badRequest(DEAL_MESSAGE);
        const channelOptionIds = channelIdsOf(body);
        if (!channelOptionIds) return optionUnavailable();
        const note = appendNote(salesLeadId(params), {
          type: body.type,
          date: body.date || kstDay(0),
          channelOptionIds,
          content: body.content?.trim(),
          salesDealId: body.salesDealId ?? null,
          salesDealName: dealNameOf(body.salesDealId),
        });
        return HttpResponse.json(ok(note), { status: 201 });
      },
    ),

    http.put(
      '*/api/v1/admin/sales-leads/:salesLeadId/timeline-notes/:noteId',
      async ({ params, request }) => {
        if (!salesLeadExists(salesLeadId(params))) return leadNotFound();
        const note = find(params);
        if (!note || note.deleted) return noteNotFound();
        if (note.type === DEAL_CHANGE) return badRequest('[type] 딜 변경 메모는 고칠 수 없습니다.');
        const body = (await request.json()) as NoteRequest;
        if (nonPositiveDeal(body.salesDealId)) return badRequest(POSITIVE_DEAL_MESSAGE);
        if (body.type !== note.type) return badRequest('[type] 구분은 바꿀 수 없습니다.');
        if (note.type !== 'STAGE_CHANGE') {
          if (note.type === 'SCHEDULED' && !body.date) {
            return badRequest('[date] 예정은 날짜가 필요합니다.');
          }
          if (!body.content?.trim()) return badRequest('[content] 내용을 적어 주세요.');
        }
        // 지운 딜이 붙은 메모도 다른 칸을 고칠 수 있게, 붙어 있던 딜을 그대로 보내면 받는다.
        if (
          'salesDealId' in body &&
          body.salesDealId !== note.salesDealId &&
          invalidDeal(note.salesLeadId, body.salesDealId)
        ) {
          return badRequest(DEAL_MESSAGE);
        }
        const channelOptionIds = channelIdsOf(body);
        if (!channelOptionIds) return optionUnavailable();
        Object.assign(note, {
          ...('salesDealId' in body && body.salesDealId !== note.salesDealId
            ? { salesDealId: body.salesDealId ?? null, salesDealName: dealNameOf(body.salesDealId) }
            : {}),
          date: body.date || note.date,
          channelOptionIds,
          content: body.content?.trim() || undefined,
          updatedAt: kstNow(),
        });
        return HttpResponse.json(ok(toResponse(note)));
      },
    ),

    http.delete('*/api/v1/admin/sales-leads/:salesLeadId/timeline-notes/:noteId', ({ params }) => {
      if (!salesLeadExists(salesLeadId(params))) return leadNotFound();
      const note = find(params);
      if (!note) return noteNotFound();
      if (note.type === DEAL_CHANGE) return badRequest('[type] 딜 변경 메모는 지울 수 없습니다.');
      note.deleted = true;
      return HttpResponse.json(ok(null));
    }),
  ];
}

/** 저장소를 비운다. 리드 목이 시드를 다시 만들기 전에 부른다. */
export function clearNotes(): void {
  store = { notes: [], nextNoteId: 1 };
}
