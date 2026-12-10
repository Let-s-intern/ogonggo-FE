import { useState, type FormEvent } from 'react';
import { Badge, Button, Callout, Input, Select, Textarea, type BadgeProps } from '@ogonggo/ui';
import type { AdminSalesTimelineNoteResponse } from '@ogonggo/api/src/admin';
import {
  useCreateTimelineNote,
  useDeleteTimelineNote,
  useReplaceTimelineNote,
  type TimelineNoteInput,
} from '@/entities/sales-timeline/api/useTimelineNotes';
import {
  DEAL_CHANGE_NOTE_TYPE,
  SALES_TIMELINE_NOTE_ADDABLE_TYPES,
  isDealChangeNote,
  salesStageNameLabel,
  salesTimelineNoteTypeLabel,
} from '@/entities/sales-timeline/model/labels';
import { useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { noteSalesDealId, noteSalesDealName } from '@/entities/sales-timeline/model/deal';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { SegmentedToggle } from '@/shared/ui/SegmentedToggle';
import { NoteChannelPicker } from './NoteFormControls';

/** 구분별 배지 색. 기록은 회색, 예정은 파랑, 상태변경은 보라로 눈에 띄는 순서를 둔다. */
const TYPE_TONES: Record<string, BadgeProps['tone']> = {
  RECORD: 'neutral',
  SCHEDULED: 'main',
  STAGE_CHANGE: 'success',
  [DEAL_CHANGE_NOTE_TYPE]: 'success',
};

/**
 * 타임라인 메모(리드·고객사 상세 오른쪽, 백엔드 LC-3704). 컨택 기록(`RECORD`)·다음 일정(`SCHEDULED`)·단계 변경 이력
 * (`STAGE_CHANGE`)이 날짜 늦은 순으로 한 줄에 쌓인다. 순서는 서버가 정해 주는 대로 그린다.
 *
 * - 추가는 기록·예정만 받는다. 예정은 날짜가 필수이고 기록은 날짜를 비우면 오늘이다. 상태변경 메모는 단계를 바꾸면 서버가 만든다.
 * - 수정은 날짜·채널·내용을 통째로 바꾸고 구분은 원래 값 그대로 보낸다. 상태변경 메모는 내용만 고칠 수 있다(서버 규칙).
 *   수정 칸은 줄의 `수정` 버튼이나 줄 더블클릭으로 연다.
 * - 채널은 메모 채널 옵션에서 고르고 옵션 id 를 보낸다. 메모에는 채널 이름이 함께 와서 그대로 보인다.
 * - 딜 변경 메모(`DEAL_CHANGE`)는 딜을 만들고 고치고 지우면 서버가 남기는 시스템 메모라 수정·삭제 버튼이 없고 더블클릭해도
 *   열리지 않는다. 내용(딜 이름과 바뀐 칸)을 줄마다 그대로 보인다.
 * - 상태변경 메모의 앞뒤 단계는 바꿀 때 이름이 글자로 저장돼 있어 단계 이름을 나중에 바꿔도 그때 이름으로 보인다.
 * - 리드와 고객사는 한 행이라 구분을 바꿔도 메모는 그대로 이어진다.
 * - 기록·예정 메모에 이 리드의 딜 하나를 붙일 수 있다(선택, PRD `prd-sales-deal-board.md` 5장). 딜이 붙은 예정은 세일즈 보드
 *   캘린더에 딜 이름으로 보인다. 이 리드에 딜이 없으면 고르는 칸을 감춘다.
 * - 딜 변경 메모와 딜을 붙인 메모에는 작은 태그 `딜 · <이름>` 을 단다(2026-12-09 사용자). 내용이 길어도 어떤 딜인지 늘 보인다.
 *   이름은 지금 딜 이름이고, 누르면 상세 안에서 그 딜이 펼쳐진다(`onOpenDeal`). 지운 딜은 메모에 남은 이름으로 `지운 딜 · <이름>`
 *   을 보이고 누를 수 없다. 다른 리드로 옮긴 딜도 이 상세에 없어 누를 수 없다.
 * - 딜 보기(`dealId`, 2026-12-09 사용자)에서는 그 딜이 붙은 메모(딜 변경, 딜 붙은 기록·예정)만 보이고, 새 메모는 그 딜이 미리
 *   골라진 채 시작한다.
 */
export function TimelineNotes({
  salesLeadId,
  notes: allNotes,
  dealId,
  onOpenDeal,
}: {
  salesLeadId: number;
  notes: AdminSalesTimelineNoteResponse[];
  /** 딜 보기. 이 딜이 붙은 메모만 보이고 새 메모에 이 딜을 미리 고른다. */
  dealId?: number;
  /** 딜 태그를 누르면 그 딜을 펼친다. 없으면 태그를 누를 수 없다. */
  onOpenDeal?: (salesDealId: number) => void;
}) {
  const create = useCreateTimelineNote(salesLeadId);
  const [editingId, setEditingId] = useState<number | null>(null);
  const { data: allDeals = [], isSuccess: dealsLoaded } = useSalesDeals();
  const deals = allDeals.filter((deal) => deal.salesLeadId === salesLeadId);
  const notes =
    dealId == null ? allNotes : allNotes.filter((note) => noteSalesDealId(note) === dealId);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-gray-900">
        {dealId == null ? '타임라인' : '이 딜의 타임라인'}
      </h3>
      <NoteForm
        // 추가가 끝나면 새 메모가 늘어나 폼이 처음 상태로 돌아간다.
        key={`new-${notes.length}`}
        initial={{
          type: 'RECORD',
          date: todayInSeoul(),
          channelOptionIds: [],
          content: '',
          salesDealId: dealId ?? null,
        }}
        deals={deals}
        submitLabel="메모 추가"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) => create.mutate(input)}
      />
      {notes.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">
          {dealId == null ? '아직 타임라인 메모가 없습니다.' : '이 딜이 붙은 메모가 없습니다.'}
        </p>
      ) : (
        <ol className="flex flex-col">
          {notes.map((note) =>
            editingId === note.id ? (
              <li key={note.id} className="border-l-2 border-blue-200 py-2 pl-4">
                <EditNote
                  salesLeadId={salesLeadId}
                  note={note}
                  deals={deals}
                  onDone={() => setEditingId(null)}
                />
              </li>
            ) : (
              <NoteItem
                key={note.id}
                salesLeadId={salesLeadId}
                note={note}
                dealTag={dealTagOf(note, salesLeadId, allDeals, dealsLoaded)}
                onOpenDeal={onOpenDeal}
                onEdit={() => setEditingId(note.id)}
              />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

/** 메모의 딜 태그. 딜이 붙지 않았으면 `null`. */
interface DealTag {
  salesDealId: number;
  label: string;
  /** 이 상세에서 펼칠 수 있는지(이 리드의 지우지 않은 딜). */
  openable: boolean;
}

function dealTagOf(
  note: AdminSalesTimelineNoteResponse,
  salesLeadId: number,
  allDeals: SalesDeal[],
  dealsLoaded: boolean,
): DealTag | null {
  const salesDealId = noteSalesDealId(note);
  if (salesDealId == null) return null;
  const saved = noteSalesDealName(note);
  const deal = allDeals.find((item) => item.id === salesDealId);
  // 딜 목록을 아직 못 읽었으면 지운 딜로 단정하지 않고 남은 이름만 보인다.
  if (!deal && dealsLoaded) {
    return { salesDealId, label: `지운 딜${saved ? ` · ${saved}` : ''}`, openable: false };
  }
  return {
    salesDealId,
    label: `딜 · ${deal?.name ?? saved ?? salesDealId}`,
    openable: deal?.salesLeadId === salesLeadId,
  };
}

function NoteItem({
  salesLeadId,
  note,
  dealTag,
  onOpenDeal,
  onEdit,
}: {
  salesLeadId: number;
  note: AdminSalesTimelineNoteResponse;
  dealTag: DealTag | null;
  onOpenDeal?: (salesDealId: number) => void;
  onEdit: () => void;
}) {
  const remove = useDeleteTimelineNote(salesLeadId);
  const isStageChange = note.type === 'STAGE_CHANGE';
  const isSystem = isDealChangeNote(note.type);
  return (
    <li
      title={isSystem ? undefined : '더블클릭해서 수정'}
      // 줄 어디를 더블클릭해도 수정 칸이 열린다. 수정·삭제 버튼을 빠르게 두 번 누른 것은 버튼 동작만 한다.
      onDoubleClick={(event) => {
        if (!isSystem && !(event.target as HTMLElement).closest('button')) onEdit();
      }}
      className="group border-l-2 border-gray-200 py-2 pl-4 transition-colors hover:bg-gray-50"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          {/* 딜 변경 메모는 구분 배지를 달지 않는다. 딜 태그가 어떤 딜의 기록인지 대신 보인다(2026-12-09 사용자). */}
          {isDealChangeNote(note.type) ? null : (
            <Badge tone={TYPE_TONES[note.type] ?? 'neutral'}>
              {salesTimelineNoteTypeLabel(note.type)}
            </Badge>
          )}
          <span className="text-xs font-semibold text-gray-500">{note.date}</span>
          {note.channels.map((channel) => (
            <span key={channel.id} className="text-xs text-gray-500">
              {channel.name}
            </span>
          ))}
          {dealTag ? (
            dealTag.openable && onOpenDeal ? (
              <button
                type="button"
                title="눌러서 이 딜 펼치기"
                onClick={() => onOpenDeal(dealTag.salesDealId)}
                className="max-w-60 truncate rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
              >
                {dealTag.label}
              </button>
            ) : (
              <span className="max-w-60 truncate rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500">
                {dealTag.label}
              </span>
            )
          ) : null}
        </span>
        {isSystem ? null : (
          <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <Button size="sm" variant="ghost" onClick={onEdit}>
              수정
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm('이 메모를 지울까요?')) remove.mutate(note.id);
              }}
            >
              삭제
            </Button>
          </span>
        )}
      </div>
      {isStageChange ? (
        <p className="pt-1 text-sm font-semibold text-gray-900">
          {salesStageNameLabel(note.fromStage)} → {salesStageNameLabel(note.toStage)}
        </p>
      ) : null}
      {note.content ? (
        <p className="pt-1 text-sm whitespace-pre-wrap text-gray-900">{note.content}</p>
      ) : null}
      {note.author?.name ? <p className="pt-1 text-xs text-gray-400">{note.author.name}</p> : null}
      {remove.isError ? (
        <Callout tone="error" className="mt-2">
          {serverErrorMessage(remove.error) ?? '메모를 지우지 못했습니다.'}
        </Callout>
      ) : null}
    </li>
  );
}

function EditNote({
  salesLeadId,
  note,
  deals,
  onDone,
}: {
  salesLeadId: number;
  note: AdminSalesTimelineNoteResponse;
  deals: SalesDeal[];
  onDone: () => void;
}) {
  const replace = useReplaceTimelineNote(salesLeadId);
  return (
    <NoteForm
      initial={{
        type: note.type,
        date: note.date,
        channelOptionIds: note.channels.map((channel) => channel.id),
        content: note.content ?? '',
        salesDealId: noteSalesDealId(note),
      }}
      deals={deals}
      lockType
      submitLabel="저장"
      pending={replace.isPending}
      error={replace.error}
      onCancel={onDone}
      onSubmit={(input) => replace.mutate({ noteId: note.id, ...input }, { onSuccess: onDone })}
    />
  );
}

interface NoteFormValues {
  type: TimelineNoteInput['type'];
  date: string;
  channelOptionIds: number[];
  content: string;
  salesDealId: number | null;
}

/**
 * 추가와 수정이 같은 칸을 쓴다. 기록·예정은 내용이 필수이고 예정은 날짜도 필수다. 상태변경 메모는 내용을 비울 수 있다.
 * 수정에서는 구분을 바꾸지 못한다(`lockType`).
 *
 * 채널 목록은 지금 있는 메모 채널 옵션만 보인다. 지운 채널이 달린 메모를 고치면 그 채널은 저장할 때 빠진다 — 서버가 지운
 * 옵션 id 를 400 으로 거절해서, 그대로 보내면 다른 칸도 고칠 수 없다. 옵션을 아직 못 읽었으면 거르지 않고 보낸다.
 */
function NoteForm({
  initial,
  deals,
  lockType = false,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial: NoteFormValues;
  /** 이 리드의 딜. 붙일 딜을 고른다. */
  deals: SalesDeal[];
  lockType?: boolean;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: TimelineNoteInput) => void;
  onCancel?: () => void;
}) {
  const [type, setType] = useState(initial.type);
  const [date, setDate] = useState(initial.date);
  const { data: channelOptions } = useSalesOptions('NOTE_CHANNEL');
  const [channelOptionIds, setChannelOptionIds] = useState(initial.channelOptionIds);
  const [content, setContent] = useState(initial.content);
  const [salesDealId, setSalesDealId] = useState(initial.salesDealId);
  // 상태변경 메모는 딜을 붙이지 않는다. 붙은 딜이 지워졌으면 그 값도 선택지에 남겨 저장해도 떨어지지 않게 한다.
  const canAttachDeal =
    type !== 'STAGE_CHANGE' && (deals.length > 0 || initial.salesDealId != null);
  const dealChoices = [
    { value: '', label: '딜 없음' },
    ...deals.map((deal) => ({ value: String(deal.id), label: deal.name })),
    ...(initial.salesDealId != null && !deals.some((deal) => deal.id === initial.salesDealId)
      ? [{ value: String(initial.salesDealId), label: '지운 딜' }]
      : []),
  ];
  const contentOptional = type === 'STAGE_CHANGE';
  const canSubmit =
    !pending &&
    (contentOptional || Boolean(content.trim())) &&
    (type !== 'SCHEDULED' || Boolean(date));

  const toggleChannel = (channelOptionId: number) =>
    setChannelOptionIds((previous) =>
      previous.includes(channelOptionId)
        ? previous.filter((item) => item !== channelOptionId)
        : [...previous, channelOptionId],
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      type,
      date: date || undefined,
      channelOptionIds: channelOptions
        ? channelOptionIds.filter((id) => channelOptions.some((option) => option.id === id))
        : channelOptionIds,
      content: content.trim() || undefined,
      ...(canAttachDeal ? { salesDealId } : {}),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-md bg-gray-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {lockType ? (
          <Badge tone={TYPE_TONES[type] ?? 'neutral'}>{salesTimelineNoteTypeLabel(type)}</Badge>
        ) : (
          // 구분은 둘 중 하나라 붙은 토글로 둔다. 여러 개 고르는 메모 채널과 같은 칩이면 구분이 안 된다.
          <SegmentedToggle
            label="메모 구분"
            options={SALES_TIMELINE_NOTE_ADDABLE_TYPES}
            value={type}
            onChange={setType}
          />
        )}
        <Input
          type="date"
          aria-label={type === 'SCHEDULED' ? '예정일' : '날짜'}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-9 w-40 text-sm"
        />
        <NoteChannelPicker
          options={channelOptions ?? []}
          value={channelOptionIds}
          onToggle={toggleChannel}
        />
        {canAttachDeal ? (
          <Select
            aria-label="붙일 딜"
            options={dealChoices}
            value={salesDealId == null ? '' : String(salesDealId)}
            onChange={(event) =>
              setSalesDealId(event.target.value ? Number(event.target.value) : null)
            }
            className="h-9 max-w-56 text-sm"
          />
        ) : null}
        <span className="flex-1" />
        {onCancel ? (
          <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
            취소
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!canSubmit}>
          {pending ? '저장 중' : submitLabel}
        </Button>
      </div>
      <Textarea
        aria-label="메모 내용"
        rows={2}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={
          type === 'SCHEDULED'
            ? '할 일을 적어 주세요. 예: 소개서 후속 전화'
            : '한 일을 적어 주세요. 예: 통화함, 소개서 메일로 보냄'
        }
      />
      {error ? (
        <Callout tone="error">{serverErrorMessage(error) ?? '메모를 저장하지 못했습니다.'}</Callout>
      ) : null}
    </form>
  );
}
