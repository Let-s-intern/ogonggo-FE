import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Input, Select, Textarea, cn, type SelectOption } from '@ogonggo/ui';
import { AdditionalContactsEditor, type SalesLeadContactLine } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 상세의 더블클릭 수정. 칸은 평소 값을 보이고, 더블클릭하면 그 자리에서 입력 칸으로 바뀐다. 저장은 부르는 쪽이 한다 —
 * 서버에 칸 하나만 바꾸는 경로가 없어 지금 상세 값 전체에 이 칸만 바꿔 PUT 으로 보낸다.
 *
 * - Esc 는 이 칸만 닫는다. 위로 올리면 상세 모달까지 닫혀 막는다(`CompanyNameCombobox` 와 같은 방식).
 * - 한글 조합 중의 Enter 는 글자를 확정하는 키라 저장으로 받지 않는다.
 * - 바뀐 것이 없으면 요청 없이 닫는다.
 * - 저장이 실패하면 칸을 닫지 않고 입력을 남긴 채 아래에 오류를 보인다.
 */
export interface InlineEditorProps {
  initial: string;
  pending: boolean;
  error: unknown;
  onSave: (value: string) => void;
  onCancel: () => void;
}

export function Editable({
  editing,
  onEdit,
  display,
  editor,
  inline = false,
}: {
  editing: boolean;
  onEdit: () => void;
  display: ReactNode;
  /** 고치는 중일 때만 그린다. 입력 칸은 열릴 때의 값으로 시작해야 해서 미리 만들지 않는다. */
  editor: () => ReactNode;
  /** 글줄 안의 칸(모달 제목의 회사명·이름). 제목(`h2`) 안이라 `div` 대신 `span` 으로 그린다. */
  inline?: boolean;
}) {
  if (editing) return <>{editor()}</>;
  const Tag = inline ? 'span' : 'div';
  return (
    <Tag
      title="더블클릭해서 수정"
      onDoubleClick={onEdit}
      className={cn(
        '-mx-1 rounded px-1 transition-colors hover:bg-gray-100',
        inline ? 'inline-block' : 'block',
      )}
    >
      {display}
    </Tag>
  );
}

/** 칸 아래 줄. 저장 중이면 그 표시를, 아니면 오류를 보인다. 칸이 제목(`h2`) 안에도 들어가 `p` 대신 `span` 이다. */
function Status({
  pending,
  error,
  invalid,
}: {
  pending: boolean;
  error: unknown;
  invalid?: string;
}) {
  if (pending) return <span className="block pt-1 text-xs font-normal text-gray-500">저장 중</span>;
  const message =
    invalid ??
    (error
      ? (serverErrorMessage(error) ?? '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      : null);
  return message ? (
    <span className="block pt-1 text-xs font-normal text-error">{message}</span>
  ) : null;
}

const cancelOnEscape = (event: KeyboardEvent, onCancel: () => void) => {
  if (event.key !== 'Escape') return false;
  event.preventDefault();
  event.stopPropagation();
  onCancel();
  return true;
};

/** 한 줄 글자 칸. Enter·칸 밖 클릭 저장, Esc 취소. `required` 를 주면 비운 채로는 보내지 않고 그 문구를 보인다. */
export function InlineInput({
  initial,
  pending,
  error,
  onSave,
  onCancel,
  label,
  required,
  type,
  maxLength,
  className,
}: InlineEditorProps & {
  label: string;
  required?: string;
  type?: 'text' | 'email' | 'url';
  maxLength?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState<string>();

  const commit = () => {
    if (pending) return;
    if (draft.trim() === initial.trim()) {
      onCancel();
      return;
    }
    if (required && !draft.trim()) {
      setInvalid(required);
      return;
    }
    onSave(draft);
  };

  return (
    <span className={cn('block', className)}>
      <Input
        autoFocus
        aria-label={label}
        type={type ?? 'text'}
        value={draft}
        readOnly={pending}
        maxLength={maxLength}
        onChange={(event) => {
          setDraft(event.target.value);
          setInvalid(undefined);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || cancelOnEscape(event, onCancel)) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        // 제목(굵은 글자) 안에서도 입력 글자는 보통 굵기다.
        className="h-9 px-3 text-sm font-normal"
      />
      <Status pending={pending} error={error} invalid={invalid} />
    </span>
  );
}

/** 선택 칸. 고르면 바로 저장하고, 고르지 않고 칸 밖을 누르거나 Esc 면 닫는다. */
export function InlineSelect({
  initial,
  pending,
  error,
  onSave,
  onCancel,
  label,
  options,
}: InlineEditorProps & { label: string; options: SelectOption[] }) {
  const [draft, setDraft] = useState(initial);

  const commit = (value: string) => {
    if (pending) return;
    if (value === initial) {
      onCancel();
      return;
    }
    onSave(value);
  };

  return (
    <span className="block">
      <Select
        autoFocus
        aria-label={label}
        className="w-full"
        options={options}
        value={draft}
        disabled={pending}
        onChange={(event) => {
          setDraft(event.target.value);
          commit(event.target.value);
        }}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => cancelOnEscape(event, onCancel)}
      />
      <Status pending={pending} error={error} />
    </span>
  );
}

/**
 * 여러 줄 칸(고정 메모). Enter 는 줄바꿈이라 Ctrl/Cmd+Enter 와 저장 버튼으로 저장하고, Esc 와 취소 버튼으로 닫는다.
 * 칸 밖 클릭으로는 저장하지 않는다 — 취소 버튼을 누르는 순간에도 칸 밖 클릭이 먼저 일어나 저장돼 버린다.
 */
export function InlineTextarea({
  initial,
  pending,
  error,
  onSave,
  onCancel,
  label,
  maxLength,
}: InlineEditorProps & { label: string; maxLength?: number }) {
  const [draft, setDraft] = useState(initial);

  const commit = () => {
    if (pending) return;
    if (draft.trim() === initial.trim()) {
      onCancel();
      return;
    }
    onSave(draft);
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        autoFocus
        aria-label={label}
        rows={4}
        value={draft}
        readOnly={pending}
        maxLength={maxLength}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || cancelOnEscape(event, onCancel)) return;
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            commit();
          }
        }}
        className="text-sm"
      />
      <div className="flex items-center justify-end gap-2">
        <span className="flex-1">
          <Status pending={false} error={error} />
        </span>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button size="sm" disabled={pending} onClick={commit}>
          {pending ? '저장 중' : '저장'}
        </Button>
      </div>
    </div>
  );
}

/** 보낼 줄만(종류와 값이 다 있는 줄), 값은 앞뒤 공백을 떼고. 바뀌었는지 견줄 때 쓴다. */
const filledLines = (lines: SalesLeadContactLine[]) =>
  JSON.stringify(
    lines
      .filter((line) => line.channelOptionId && line.value.trim())
      .map((line) => [line.channelOptionId, line.value.trim()]),
  );

/**
 * 추가 연락수단 줄들. 줄을 더하고 지우는 동안 칸 밖으로 포커스가 오가므로 칸 밖 클릭으로 저장하지 않는다. 저장 버튼과
 * Ctrl/Cmd+Enter 로 저장하고, Esc 와 취소 버튼으로 닫는다(고정 메모와 같다). 목록은 통째로 바뀐다(PUT).
 */
export function InlineContacts({
  initial,
  channels,
  pending,
  error,
  onSave,
  onCancel,
}: {
  initial: SalesLeadContactLine[];
  channels: SelectOption[];
  pending: boolean;
  error: unknown;
  onSave: (lines: SalesLeadContactLine[]) => void;
  onCancel: () => void;
}) {
  // 줄이 없으면 빈 줄 하나로 연다. 더블클릭한 뜻이 하나 더하려는 것이라서다.
  const [draft, setDraft] = useState<SalesLeadContactLine[]>(
    initial.length > 0 ? initial : [{ channelOptionId: '', value: '' }],
  );

  const commit = () => {
    if (pending) return;
    if (filledLines(draft) === filledLines(initial)) {
      onCancel();
      return;
    }
    onSave(draft);
  };

  return (
    <div
      className="flex flex-col gap-2"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || cancelOnEscape(event, onCancel)) return;
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          commit();
        }
      }}
    >
      <AdditionalContactsEditor
        lines={draft}
        onChange={setDraft}
        channels={channels}
        disabled={pending}
        autoFocusFirst
      />
      <div className="flex items-center justify-end gap-2">
        <span className="flex-1">
          <Status pending={false} error={error} />
        </span>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button size="sm" disabled={pending} onClick={commit}>
          {pending ? '저장 중' : '저장'}
        </Button>
      </div>
    </div>
  );
}
