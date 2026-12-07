import { useState, type FormEvent } from 'react';
import { Badge, Button, Callout, Chip, Input, Textarea, type BadgeProps } from '@ogonggo/ui';
import type { AdminSalesTimelineNoteResponse } from '@ogonggo/api/src/admin';
import {
  useCreateTimelineNote,
  useDeleteTimelineNote,
  useReplaceTimelineNote,
  type TimelineNoteInput,
  type TimelineTarget,
} from '@/entities/sales-timeline/api/useTimelineNotes';
import {
  SALES_TIMELINE_NOTE_ADDABLE_TYPES,
  SALES_TIMELINE_NOTE_CHANNEL_OPTIONS,
  salesStageNameLabel,
  salesTimelineNoteChannelLabel,
  salesTimelineNoteTypeLabel,
} from '@/entities/sales-timeline/model/labels';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 구분별 배지 색. 기록은 회색, 예정은 파랑, 상태변경은 보라로 눈에 띄는 순서를 둔다. */
const TYPE_TONES: Record<string, BadgeProps['tone']> = {
  RECORD: 'neutral',
  SCHEDULED: 'main',
  STAGE_CHANGE: 'success',
};

/**
 * 타임라인 메모(리드·고객사 상세 오른쪽, 백엔드 LC-3704). 컨택 기록(`RECORD`)·다음 일정(`SCHEDULED`)·단계 변경 이력
 * (`STAGE_CHANGE`)이 날짜 늦은 순으로 한 줄에 쌓인다. 순서는 서버가 정해 주는 대로 그린다.
 *
 * - 추가는 기록·예정만 받는다. 예정은 날짜가 필수이고 기록은 날짜를 비우면 오늘이다. 상태변경 메모는 단계를 바꾸면 서버가 만든다.
 * - 수정은 날짜·채널·내용을 통째로 바꾸고 구분은 원래 값 그대로 보낸다. 상태변경 메모는 내용만 고칠 수 있다(서버 규칙).
 * - 리드에서 보낸 고객사의 타임라인에는 리드 때의 메모도 이어서 보인다.
 */
export function TimelineNotes({
  target,
  notes,
}: {
  target: TimelineTarget;
  notes: AdminSalesTimelineNoteResponse[];
}) {
  const create = useCreateTimelineNote(target);
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-gray-900">타임라인</h3>
      <NoteForm
        // 추가가 끝나면 새 메모가 늘어나 폼이 처음 상태로 돌아간다.
        key={`new-${notes.length}`}
        initial={{ type: 'RECORD', date: todayInSeoul(), channels: [], content: '' }}
        submitLabel="메모 추가"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) => create.mutate(input)}
      />
      {notes.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">아직 타임라인 메모가 없습니다.</p>
      ) : (
        <ol className="flex flex-col">
          {notes.map((note) =>
            editingId === note.id ? (
              <li key={note.id} className="border-l-2 border-blue-200 py-2 pl-4">
                <EditNote target={target} note={note} onDone={() => setEditingId(null)} />
              </li>
            ) : (
              <NoteItem
                key={note.id}
                target={target}
                note={note}
                onEdit={() => setEditingId(note.id)}
              />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

function NoteItem({
  target,
  note,
  onEdit,
}: {
  target: TimelineTarget;
  note: AdminSalesTimelineNoteResponse;
  onEdit: () => void;
}) {
  const remove = useDeleteTimelineNote(target);
  const isStageChange = note.type === 'STAGE_CHANGE';
  return (
    <li className="group border-l-2 border-gray-200 py-2 pl-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={TYPE_TONES[note.type] ?? 'neutral'}>
            {salesTimelineNoteTypeLabel(note.type)}
          </Badge>
          <span className="text-xs font-semibold text-gray-500">{note.date}</span>
          {note.channels.map((channel) => (
            <span key={channel} className="text-xs text-gray-500">
              {salesTimelineNoteChannelLabel(channel)}
            </span>
          ))}
        </span>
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
  target,
  note,
  onDone,
}: {
  target: TimelineTarget;
  note: AdminSalesTimelineNoteResponse;
  onDone: () => void;
}) {
  const replace = useReplaceTimelineNote(target);
  return (
    <NoteForm
      initial={{
        type: note.type,
        date: note.date,
        channels: note.channels,
        content: note.content ?? '',
      }}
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
  channels: TimelineNoteInput['channels'];
  content: string;
}

/**
 * 추가와 수정이 같은 칸을 쓴다. 기록·예정은 내용이 필수이고 예정은 날짜도 필수다. 상태변경 메모는 내용을 비울 수 있다.
 * 수정에서는 구분을 바꾸지 못한다(`lockType`).
 */
function NoteForm({
  initial,
  lockType = false,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial: NoteFormValues;
  lockType?: boolean;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: TimelineNoteInput) => void;
  onCancel?: () => void;
}) {
  const [type, setType] = useState(initial.type);
  const [date, setDate] = useState(initial.date);
  const [channels, setChannels] = useState(initial.channels);
  const [content, setContent] = useState(initial.content);
  const contentOptional = type === 'STAGE_CHANGE';
  const canSubmit =
    !pending &&
    (contentOptional || Boolean(content.trim())) &&
    (type !== 'SCHEDULED' || Boolean(date));

  const toggleChannel = (channel: TimelineNoteInput['channels'][number]) =>
    setChannels((previous) =>
      previous.includes(channel)
        ? previous.filter((item) => item !== channel)
        : [...previous, channel],
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      type,
      date: date || undefined,
      channels,
      content: content.trim() || undefined,
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-md bg-gray-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {lockType ? (
          <Badge tone={TYPE_TONES[type] ?? 'neutral'}>{salesTimelineNoteTypeLabel(type)}</Badge>
        ) : (
          <div role="radiogroup" aria-label="메모 구분" className="flex gap-1">
            {SALES_TIMELINE_NOTE_ADDABLE_TYPES.map((option) => (
              <Chip
                key={option.value}
                tone={type === option.value ? 'blue' : 'gray'}
                aria-pressed={type === option.value}
                onClick={() => setType(option.value)}
              >
                {option.label}
              </Chip>
            ))}
          </div>
        )}
        <Input
          type="date"
          aria-label={type === 'SCHEDULED' ? '예정일' : '날짜'}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-9 w-40 text-sm"
        />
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
      <div className="flex flex-wrap gap-1" role="group" aria-label="연락 채널">
        {SALES_TIMELINE_NOTE_CHANNEL_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            tone={channels.includes(option.value) ? 'blue' : 'gray'}
            aria-pressed={channels.includes(option.value)}
            onClick={() => toggleChannel(option.value)}
          >
            {option.label}
          </Chip>
        ))}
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
