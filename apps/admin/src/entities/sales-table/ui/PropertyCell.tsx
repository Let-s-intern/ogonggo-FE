import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { cn } from '@ogonggo/ui';
import { MenuButton, Popover } from '@/shared/ui/Popover';
import type { PropertyOption } from '../model/types';
import type { CellValue, PropertyColumn } from '../model/value';

/** 노션의 선택지 색과 비슷한 옅은 칩 색. 선택지 순서로 돌려 쓴다(저장하지 않아 순서를 바꾸면 색도 바뀐다). */
const CHIP_COLORS = [
  'bg-gray-200/70 text-gray-800',
  'bg-blue-100 text-blue-800',
  'bg-emerald-100 text-emerald-800',
  'bg-amber-100 text-amber-900',
  'bg-rose-100 text-rose-800',
  'bg-violet-100 text-violet-800',
  'bg-orange-100 text-orange-800',
  'bg-sky-100 text-sky-800',
];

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
        'inline-block max-w-full truncate rounded-[3px] px-1.5 text-[13px] leading-5',
        CHIP_COLORS[index % CHIP_COLORS.length],
      )}
    >
      {option.name}
    </span>
  );
}

const selectedOptions = (column: PropertyColumn, value: CellValue) => {
  const ids = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return ids.flatMap((id) => column.options?.find((option) => option.id === id) ?? []);
};

/** 값을 그대로 보이는 기본 모양. 빈 칸은 노션처럼 아무것도 그리지 않는다. */
export function CellDisplay({ column, value }: { column: PropertyColumn; value: CellValue }) {
  if (value === null || value === '') return null;
  switch (column.type) {
    case 'SELECT':
    case 'MULTI_SELECT':
      return (
        <span className="flex flex-wrap gap-1">
          {selectedOptions(column, value).map((option) => (
            <OptionChip key={option.id} option={option} options={column.options ?? []} />
          ))}
        </span>
      );
    case 'CHECKBOX':
      return (
        <input
          type="checkbox"
          checked={value === true}
          readOnly
          tabIndex={-1}
          className="pointer-events-none size-4 accent-blue-600"
        />
      );
    case 'URL':
      return (
        <a
          href={String(value)}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="line-clamp-2 break-all text-gray-700 underline decoration-gray-300 underline-offset-2"
        >
          {String(value)}
        </a>
      );
    case 'NUMBER':
      return (
        <span className="block text-right [font-variant-numeric:tabular-nums]">
          {Number(value).toLocaleString('ko-KR')}
        </span>
      );
    default:
      return <span className="line-clamp-2 break-words">{String(value)}</span>;
  }
}

/** 칸 안쪽 여백. 표의 칸과 상세의 속성 줄이 같은 여백을 쓴다. */
const CELL_BOX = 'block min-h-[34px] w-full px-2 py-[7px] text-left text-sm';

/**
 * 칸 하나. 노션처럼 칸 어디를 눌러도 그 자리에서 고친다. 고칠 수 없는 칸(계산되는 기본 컬럼)은 옅은 회색으로 두고 값만
 * 보인다.
 *
 * - 글자·숫자·URL·날짜: 입력 칸. Enter 나 칸 밖을 누르면 저장, Esc 는 취소. 한글 조합 중의 Enter 는 저장으로 받지 않는다.
 *   날짜는 달력에서 고르는 순간 저장한다.
 * - 선택·다중 선택: 선택지 창. `onCreateOption` 을 주면 없는 이름을 적어 선택지를 바로 만든다.
 * - 체크박스: 누르면 바로 바뀐다.
 *
 * 바뀐 것이 없으면 저장하지 않는다.
 */
export function PropertyCell({
  column,
  value,
  display,
  onSave,
  onCreateOption,
}: {
  column: PropertyColumn;
  value: CellValue;
  /** 기본 모양 대신 그릴 것. 비우면 타입대로 그린다. */
  display?: ReactNode;
  onSave: (value: CellValue) => void;
  /** 선택지 만들기. 만든 선택지를 돌려준다. 만들 수 없는 컬럼(구분·담당자)은 넘기지 않는다. */
  onCreateOption?: (name: string) => Promise<PropertyOption> | PropertyOption;
}) {
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = display ?? <CellDisplay column={column} value={value} />;

  if (!column.editable) {
    return (
      <div title="기록에서 계산되어 읽기만 해요" className={cn(CELL_BOX, 'text-gray-500')}>
        {shown}
      </div>
    );
  }

  if (column.type === 'CHECKBOX') {
    return (
      <label className={cn(CELL_BOX, 'cursor-pointer')}>
        <input
          type="checkbox"
          aria-label={column.name}
          checked={value === true}
          onChange={(event) => onSave(event.target.checked)}
          className="size-4 cursor-pointer accent-blue-600"
        />
      </label>
    );
  }

  const save = (next: CellValue) => {
    setEditing(false);
    if (JSON.stringify(next) !== JSON.stringify(value)) onSave(next);
  };

  if (editing && column.type !== 'SELECT' && column.type !== 'MULTI_SELECT') {
    return (
      <TextEditor column={column} value={value} onSave={save} onCancel={() => setEditing(false)} />
    );
  }

  return (
    <>
      <div
        ref={box}
        role="button"
        tabIndex={0}
        aria-label={`${column.name} 고치기`}
        onClick={() => setEditing(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') setEditing(true);
        }}
        className={cn(
          CELL_BOX,
          'cursor-pointer hover:bg-gray-100/70',
          editing && 'shadow-[inset_0_0_0_2px_var(--color-blue-400)]',
        )}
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

function TextEditor({
  column,
  value,
  onSave,
  onCancel,
}: {
  column: PropertyColumn;
  value: CellValue;
  onSave: (value: CellValue) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const parse = (text: string): CellValue => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (column.type === 'NUMBER') {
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
      type={column.type === 'NUMBER' ? 'number' : column.type === 'DATE' ? 'date' : 'text'}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        if (column.type === 'DATE') onSave(event.target.value || null);
      }}
      onBlur={() => onSave(parse(draft))}
      onKeyDown={onKeyDown}
      className={cn(
        CELL_BOX,
        'bg-white shadow-[inset_0_0_0_2px_var(--color-blue-400)] outline-none',
      )}
    />
  );
}

/**
 * 노션의 선택지 창. 위 입력 칸에 고른 칩이 보이고, 적은 글자로 선택지를 거르고, 없는 이름이면 `만들기` 가 뜬다. 단일 선택은
 * 고르면 닫히고, 다중 선택은 열어 둔 채 여럿을 고른 뒤 닫힐 때 한 번에 저장한다.
 */
function OptionPicker({
  anchor,
  column,
  value,
  onClose,
  onSave,
  onCreateOption,
}: {
  anchor: RefObject<HTMLElement | null>;
  column: PropertyColumn;
  value: CellValue;
  onClose: () => void;
  onSave: (value: CellValue) => void;
  onCreateOption?: (name: string) => Promise<PropertyOption> | PropertyOption;
}) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const multi = column.type === 'MULTI_SELECT';
  const [selected, setSelected] = useState<string[]>(
    Array.isArray(value) ? value : typeof value === 'string' ? [value] : [],
  );
  // 방금 만든 선택지는 목록(서버 옵션·표 문서)이 다시 그려지기 전에도 칩으로 보이게 따로 쥔다.
  const [created, setCreated] = useState<PropertyOption[]>([]);
  const options = [
    ...(column.options ?? []),
    ...created.filter((item) => !column.options?.some((option) => option.id === item.id)),
  ];
  const keyword = query.trim();
  const visible = options.filter((option) =>
    option.name.toLowerCase().includes(keyword.toLowerCase()),
  );
  const canCreate = Boolean(
    onCreateOption && keyword && !options.some((option) => option.name === keyword),
  );

  const pick = (id: string) => {
    if (!multi) {
      onSave(id);
      return;
    }
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };
  const close = () => {
    if (multi) onSave(selected.length > 0 ? selected : null);
    else onClose();
  };
  const create = async () => {
    if (!onCreateOption || !keyword || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const option = await onCreateOption(keyword);
      setCreated((current) => [...current, option]);
      setQuery('');
      pick(option.id);
    } catch {
      setCreateError('선택지를 만들지 못했어요. 같은 이름이 있는지 확인해 주세요.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Popover anchor={anchor} onClose={close} className="w-64 p-0">
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 bg-gray-50 px-2 py-1.5">
        {selectedOptions({ ...column, options }, multi ? selected : value).map((option) => (
          <OptionChip key={option.id} option={option} options={options} />
        ))}
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              const only = visible.length === 1 ? visible[0] : undefined;
              if (only && !canCreate) pick(only.id);
              else void create();
            }
          }}
          placeholder={onCreateOption ? '찾거나 새로 만들기' : '찾기'}
          className="min-w-20 flex-1 bg-transparent py-0.5 text-[13px] outline-none"
        />
      </div>
      <div className="p-1">
        <p className="px-2 pt-1 pb-1 text-xs text-gray-500">
          {onCreateOption ? '옵션 선택 또는 생성' : '옵션 선택'}
        </p>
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
          <MenuButton onClick={() => void create()} disabled={creating}>
            <span className="text-gray-500">{creating ? '만드는 중' : '만들기'}</span>
            <OptionChip option={{ id: '', name: keyword }} options={[]} />
          </MenuButton>
        ) : null}
        {onCreateOption && !keyword && visible.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-gray-400">이름을 적으면 선택지를 만들어요.</p>
        ) : null}
        {!onCreateOption && visible.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-gray-400">맞는 선택지가 없어요.</p>
        ) : null}
        {createError ? <p className="px-2 py-1.5 text-xs text-red-600">{createError}</p> : null}
        {!multi && value !== null ? (
          <div className="mt-1 border-t border-gray-100 pt-1">
            <MenuButton onClick={() => onSave(null)}>비우기</MenuButton>
          </div>
        ) : null}
      </div>
    </Popover>
  );
}
