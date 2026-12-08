import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@ogonggo/ui';
import type { PropertyOption } from '@/entities/sales-table/model/types';
import type { BoardLead } from '../../model/board';
import { type CellValue, type TableColumn } from '../../model/table';
import { MenuButton, Popover } from './Popover';

const CHIP_COLORS = [
  'bg-gray-100 text-gray-700',
  'bg-blue-50 text-blue-700',
  'bg-emerald-50 text-emerald-700',
  'bg-amber-50 text-amber-800',
  'bg-rose-50 text-rose-700',
  'bg-violet-50 text-violet-700',
  'bg-sky-50 text-sky-700',
];

/** 선택지 칩. 색은 선택지 순서로 돌려 쓴다. 저장하지 않아 순서를 바꾸면 색도 바뀐다. */
export function OptionChip({
  option,
  options,
}: {
  option: PropertyOption;
  options: PropertyOption[];
}) {
  const index = Math.max(
    0,
    options.findIndex((item) => item.id === option.id),
  );
  return (
    <span
      className={cn(
        'inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs font-medium',
        CHIP_COLORS[index % CHIP_COLORS.length],
      )}
    >
      {option.name}
    </span>
  );
}

const optionsOf = (column: TableColumn, value: CellValue) => {
  const ids = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return ids.flatMap((id) => column.options?.find((option) => option.id === id) ?? []);
};

/** 값을 그대로 보이는 기본 모양. 기본 컬럼 일부는 부르는 쪽이 `display` 로 따로 그린다. */
export function CellDisplay({ column, value }: { column: TableColumn; value: CellValue }) {
  if (value === null || value === '') return <span className="text-gray-300">-</span>;
  switch (column.type) {
    case 'select':
    case 'multiSelect':
      return (
        <span className="flex flex-wrap gap-1">
          {optionsOf(column, value).map((option) => (
            <OptionChip key={option.id} option={option} options={column.options ?? []} />
          ))}
        </span>
      );
    case 'checkbox':
      return (
        <input
          type="checkbox"
          checked={value === true}
          readOnly
          tabIndex={-1}
          className="pointer-events-none size-4 accent-blue-600"
        />
      );
    case 'url':
      return (
        <a
          href={String(value)}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="line-clamp-2 break-all text-blue-600 underline"
        >
          {String(value)}
        </a>
      );
    case 'number':
      return (
        <span className="[font-variant-numeric:tabular-nums]">
          {Number(value).toLocaleString('ko-KR')}
        </span>
      );
    default:
      return <span className="line-clamp-2 break-words">{String(value)}</span>;
  }
}

/**
 * 표의 칸 하나. 노션처럼 누르면 그 자리에서 고친다. 고칠 수 없는 칸(계산되는 기본 컬럼)은 값만 보인다.
 *
 * - 글자·숫자·URL: 입력 칸. Enter 나 칸 밖을 누르면 저장, Esc 는 취소. 한글 조합 중의 Enter 는 저장으로 받지 않는다.
 * - 날짜: 날짜 입력. 고르면 바로 저장한다.
 * - 선택·다중 선택: 선택지 창. 사용자 컬럼이면 없는 이름을 적어 선택지를 바로 만든다.
 * - 체크박스: 누르면 바로 바뀐다.
 *
 * 바뀐 것이 없으면 저장하지 않는다.
 */
export function Cell({
  column,
  row,
  display,
  onSave,
  onCreateOption,
}: {
  column: TableColumn;
  row: BoardLead;
  display?: ReactNode;
  onSave: (value: CellValue) => void;
  /** 사용자 컬럼의 선택지 만들기. 만든 선택지를 돌려준다. 기본 컬럼은 서버 옵션이라 넘기지 않는다. */
  onCreateOption?: (name: string) => PropertyOption;
}) {
  const value = column.value(row);
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = display ?? <CellDisplay column={column} value={value} />;

  if (!column.editable) return <div className="min-h-6 py-0.5">{shown}</div>;

  if (column.type === 'checkbox') {
    return (
      <input
        type="checkbox"
        aria-label={column.name}
        checked={value === true}
        onChange={(event) => onSave(event.target.checked)}
        className="size-4 cursor-pointer accent-blue-600"
      />
    );
  }

  const save = (next: CellValue) => {
    setEditing(false);
    if (JSON.stringify(next) !== JSON.stringify(value)) onSave(next);
  };

  if (column.type === 'select' || column.type === 'multiSelect') {
    return (
      <>
        <div
          ref={box}
          role="button"
          tabIndex={0}
          onClick={() => setEditing(true)}
          onKeyDown={(event) => event.key === 'Enter' && setEditing(true)}
          className="-m-1 min-h-7 cursor-pointer rounded p-1 hover:bg-gray-100"
        >
          {shown}
        </div>
        {editing ? (
          <OptionPicker
            anchor={box}
            column={column}
            value={value}
            onClose={() => setEditing(false)}
            onSave={save}
            onCreateOption={onCreateOption}
          />
        ) : null}
      </>
    );
  }

  if (editing) {
    return (
      <TextEditor column={column} value={value} onSave={save} onCancel={() => setEditing(false)} />
    );
  }
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => setEditing(true)}
      onKeyDown={(event) => event.key === 'Enter' && setEditing(true)}
      className="-m-1 min-h-7 cursor-text rounded p-1 hover:bg-gray-100"
    >
      {shown}
    </div>
  );
}

function TextEditor({
  column,
  value,
  onSave,
  onCancel,
}: {
  column: TableColumn;
  value: CellValue;
  onSave: (value: CellValue) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const parse = (text: string): CellValue => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (column.type === 'number') {
      const number = Number(trimmed);
      return Number.isFinite(number) ? number : value;
    }
    return trimmed;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSave(parse(draft));
    }
  };
  return (
    <input
      autoFocus
      aria-label={column.name}
      type={column.type === 'number' ? 'number' : column.type === 'date' ? 'date' : 'text'}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        // 날짜는 달력에서 고르는 순간 끝난 입력이라 바로 저장한다.
        if (column.type === 'date') onSave(event.target.value || null);
      }}
      onBlur={() => onSave(parse(draft))}
      onKeyDown={onKeyDown}
      className="-m-1 w-full min-w-40 rounded border border-blue-400 bg-white px-1 py-0.5 text-sm outline-none"
    />
  );
}

function OptionPicker({
  anchor,
  column,
  value,
  onClose,
  onSave,
  onCreateOption,
}: {
  anchor: React.RefObject<HTMLElement | null>;
  column: TableColumn;
  value: CellValue;
  onClose: () => void;
  onSave: (value: CellValue) => void;
  onCreateOption?: (name: string) => PropertyOption;
}) {
  const [query, setQuery] = useState('');
  const multi = column.type === 'multiSelect';
  const [selected, setSelected] = useState<string[]>(
    Array.isArray(value) ? value : typeof value === 'string' ? [value] : [],
  );
  const options = column.options ?? [];
  const keyword = query.trim();
  const visible = options.filter((option) =>
    option.name.toLowerCase().includes(keyword.toLowerCase()),
  );
  const canCreate = onCreateOption && keyword && !options.some((option) => option.name === keyword);

  const pick = (id: string) => {
    if (!multi) {
      onSave(id);
      return;
    }
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };
  // 다중 선택은 고르는 동안 창을 열어 두고, 닫힐 때 한 번에 저장한다.
  const close = () => {
    if (multi) onSave(selected.length > 0 ? selected : null);
    else onClose();
  };
  const create = () => {
    if (!onCreateOption || !keyword) return;
    const option = onCreateOption(keyword);
    setQuery('');
    pick(option.id);
  };

  return (
    <Popover anchor={anchor} onClose={close} className="w-60">
      <input
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            const only = visible.length === 1 ? visible[0] : undefined;
            if (only && !canCreate) pick(only.id);
            else create();
          }
        }}
        placeholder={onCreateOption ? '찾거나 새로 만들기' : '찾기'}
        className="mb-1 w-full rounded border border-gray-200 px-2 py-1 text-[13px] outline-none focus:border-blue-400"
      />
      {visible.map((option) => (
        <MenuButton key={option.id} onClick={() => pick(option.id)}>
          {multi ? (
            <input
              type="checkbox"
              readOnly
              tabIndex={-1}
              checked={selected.includes(option.id)}
              className="pointer-events-none size-3.5 accent-blue-600"
            />
          ) : null}
          <OptionChip option={option} options={options} />
        </MenuButton>
      ))}
      {canCreate ? (
        <MenuButton onClick={create}>
          <span className="text-gray-500">만들기</span>
          <span className="font-medium">{keyword}</span>
        </MenuButton>
      ) : null}
      {visible.length === 0 && !canCreate ? (
        <p className="px-2 py-1.5 text-xs text-gray-400">선택지가 없어요.</p>
      ) : null}
      {!multi && value !== null ? (
        <div className="mt-1 border-t border-gray-100 pt-1">
          <MenuButton onClick={() => onSave(null)}>비우기</MenuButton>
        </div>
      ) : null}
    </Popover>
  );
}
