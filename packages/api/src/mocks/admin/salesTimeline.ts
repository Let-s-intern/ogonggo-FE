import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesScheduledNoteResponse,
  AdminSalesTimelineNoteRequest,
  AdminSalesTimelineNoteResponse,
} from '../../generated/admin/models';
import { generalMemberName } from './members';
import { notFound, ok } from './paging';

/**
 * 타임라인 메모(`/api/v1/admin/{sales-leads|customers}/{id}/timeline-notes`, 백엔드 LC-3704 PR #181). 리드와 고객사가
 * 같은 메모 저장소를 쓰고 경로만 다르다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 *
 * - 메모는 날짜 늦은 순, 같은 날은 나중에 쓴 것부터 준다.
 * - 추가는 기록(`RECORD`)·예정(`SCHEDULED`)만 받는다. 예정은 날짜가 필수이고 기록은 비우면 오늘이다. 내용은 기록·예정에서 필수.
 * - 상태변경(`STAGE_CHANGE`) 메모는 단계를 바꿀 때 서버가 만든다(`appendStageChange`). 직접 추가하면 400 이다.
 * - 수정은 날짜·채널·내용을 통째로 바꾸고 구분은 원래 값 그대로 보낸다. 구분을 바꾸려 하면 400 이다.
 * - 마지막 컨택일은 구분을 가리지 않고 가장 늦은 메모 날짜, 다음 일정은 오늘 이후(당일 포함) 가장 이른 예정 메모다.
 */

export type TimelineTargetType = 'SALES_LEAD' | 'CUSTOMER';

const key = (targetType: TimelineTargetType, targetId: number) => `${targetType}:${targetId}`;

interface Store {
  notes: Map<string, AdminSalesTimelineNoteResponse[]>;
  nextNoteId: number;
}

let store: Store = { notes: new Map(), nextNoteId: 1 };

/** 한국 시간 기준 날짜. `offset` 일 뒤(음수는 앞)다. */
export const kstDay = (offset: number): string => {
  const date = new Date(Date.now() + 9 * 3600_000 + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
};
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);
const author = () => ({ userId: 1, name: generalMemberName(1) ?? '관리자' });

const compare = (a: AdminSalesTimelineNoteResponse, b: AdminSalesTimelineNoteResponse) =>
  b.date.localeCompare(a.date) || b.id - a.id;

export const notesOf = (
  targetType: TimelineTargetType,
  targetId: number,
): AdminSalesTimelineNoteResponse[] =>
  [...(store.notes.get(key(targetType, targetId)) ?? [])].sort(compare);

export function lastContactedDateOf(
  targetType: TimelineTargetType,
  targetId: number,
): string | undefined {
  return notesOf(targetType, targetId)[0]?.date;
}

export function nextScheduledNoteOf(
  targetType: TimelineTargetType,
  targetId: number,
): AdminSalesScheduledNoteResponse | undefined {
  const today = kstDay(0);
  const next = notesOf(targetType, targetId)
    .filter((note) => note.type === 'SCHEDULED' && note.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)[0];
  return next ? { id: next.id, date: next.date, content: next.content } : undefined;
}

type NoteSeed = Pick<AdminSalesTimelineNoteResponse, 'type' | 'date'> &
  Partial<Pick<AdminSalesTimelineNoteResponse, 'channels' | 'content' | 'fromStage' | 'toStage'>>;

/** 메모 하나를 저장소에 둔다. 시드와 서버가 직접 만드는 상태변경 메모가 쓴다. */
export function appendNote(
  targetType: TimelineTargetType,
  targetId: number,
  seed: NoteSeed,
): AdminSalesTimelineNoteResponse {
  const at = `${seed.date}T10:00:00`;
  const note: AdminSalesTimelineNoteResponse = {
    id: store.nextNoteId++,
    type: seed.type,
    date: seed.date,
    channels: seed.channels ?? [],
    content: seed.content,
    fromStage: seed.fromStage,
    toStage: seed.toStage,
    author: author(),
    registeredAt: at,
    updatedAt: at,
  };
  store.notes.set(key(targetType, targetId), [
    ...(store.notes.get(key(targetType, targetId)) ?? []),
    note,
  ]);
  return note;
}

/** 단계를 바꿀 때 서버가 남기는 오늘 날짜의 상태변경 메모. */
export function appendStageChange(
  targetType: TimelineTargetType,
  targetId: number,
  fromStage: string,
  toStage: string,
  content?: string,
): void {
  appendNote(targetType, targetId, {
    type: 'STAGE_CHANGE',
    date: kstDay(0),
    fromStage,
    toStage,
    content: content?.trim() || undefined,
  });
}

/** 리드를 고객사로 보낼 때 리드의 메모가 고객사로 이어진다. */
export function moveNotes(
  from: { targetType: TimelineTargetType; targetId: number },
  to: { targetType: TimelineTargetType; targetId: number },
): void {
  const fromKey = key(from.targetType, from.targetId);
  const moved = store.notes.get(fromKey) ?? [];
  store.notes.delete(fromKey);
  store.notes.set(key(to.targetType, to.targetId), [
    ...(store.notes.get(key(to.targetType, to.targetId)) ?? []),
    ...moved,
  ]);
}

export function dropNotes(targetType: TimelineTargetType, targetId: number): void {
  store.notes.delete(key(targetType, targetId));
}

const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

const REQUEST_TYPES = new Set(['RECORD', 'SCHEDULED', 'STAGE_CHANGE']);

function validateCreate(body: AdminSalesTimelineNoteRequest): string | undefined {
  if (!REQUEST_TYPES.has(body.type)) return '[type] 고를 수 없는 값입니다.';
  if (body.type === 'STAGE_CHANGE') {
    return '[type] 상태변경 메모는 단계를 바꿔서 만듭니다.';
  }
  if (body.type === 'SCHEDULED' && !body.date) return '[date] 예정은 날짜가 필요합니다.';
  if (!body.content?.trim()) return '[content] 내용을 적어 주세요.';
  return undefined;
}

type Exists = (id: number) => boolean;

function handlersFor(
  base: string,
  targetType: TimelineTargetType,
  idParam: string,
  exists: Exists,
  missing: () => Response,
): HttpHandler[] {
  const targetId = (params: Record<string, unknown>) => Number(params[idParam]);
  const find = (params: Record<string, unknown>) =>
    (store.notes.get(key(targetType, targetId(params))) ?? []).find(
      (note) => note.id === Number(params.noteId),
    );
  const noteNotFound = () =>
    HttpResponse.json(notFound('타임라인 메모를 찾을 수 없습니다.'), { status: 404 });

  return [
    http.post(`*/api/v1/admin/${base}/:${idParam}/timeline-notes`, async ({ params, request }) => {
      if (!exists(targetId(params))) return missing();
      const body = (await request.json()) as AdminSalesTimelineNoteRequest;
      const error = validateCreate(body);
      if (error) return badRequest(error);
      const note = appendNote(targetType, targetId(params), {
        type: body.type,
        date: body.date || kstDay(0),
        channels: body.channels ?? [],
        content: body.content?.trim(),
      });
      return HttpResponse.json(ok(note), { status: 201 });
    }),

    http.put(
      `*/api/v1/admin/${base}/:${idParam}/timeline-notes/:noteId`,
      async ({ params, request }) => {
        if (!exists(targetId(params))) return missing();
        const note = find(params);
        if (!note) return noteNotFound();
        const body = (await request.json()) as AdminSalesTimelineNoteRequest;
        if (body.type !== note.type) return badRequest('[type] 구분은 바꿀 수 없습니다.');
        if (note.type !== 'STAGE_CHANGE') {
          if (note.type === 'SCHEDULED' && !body.date) {
            return badRequest('[date] 예정은 날짜가 필요합니다.');
          }
          if (!body.content?.trim()) return badRequest('[content] 내용을 적어 주세요.');
        }
        Object.assign(note, {
          date: body.date || note.date,
          channels: body.channels ?? [],
          content: body.content?.trim() || undefined,
          updatedAt: kstNow(),
        });
        return HttpResponse.json(ok(note));
      },
    ),

    http.delete(`*/api/v1/admin/${base}/:${idParam}/timeline-notes/:noteId`, ({ params }) => {
      if (!exists(targetId(params))) return missing();
      const note = find(params);
      if (!note) return noteNotFound();
      const k = key(targetType, targetId(params));
      store.notes.set(
        k,
        (store.notes.get(k) ?? []).filter((item) => item.id !== note.id),
      );
      return HttpResponse.json(ok({}));
    }),
  ];
}

/** 리드·고객사 목이 자기 대상이 있는지 알려 주는 함수를 넘겨 경로별 핸들러를 만든다. */
export function timelineNoteHandlers(options: {
  salesLeadExists: Exists;
  customerExists: Exists;
}): HttpHandler[] {
  return [
    ...handlersFor('sales-leads', 'SALES_LEAD', 'salesLeadId', options.salesLeadExists, () =>
      HttpResponse.json(notFound('리드를 찾을 수 없습니다.'), { status: 404 }),
    ),
    ...handlersFor('customers', 'CUSTOMER', 'customerId', options.customerExists, () =>
      HttpResponse.json(notFound('고객사를 찾을 수 없습니다.'), { status: 404 }),
    ),
  ];
}

/**
 * 한 대상 종류의 메모만 비운다. 리드·고객사 목이 시드를 다시 만들기 전에 자기 메모만 지운다 — 둘이 한 저장소를 나눠 쓰므로
 * 통째로 비우면 상대의 메모까지 사라진다.
 */
export function clearNotesOf(targetType: TimelineTargetType): void {
  for (const noteKey of store.notes.keys()) {
    if (noteKey.startsWith(`${targetType}:`)) store.notes.delete(noteKey);
  }
}
