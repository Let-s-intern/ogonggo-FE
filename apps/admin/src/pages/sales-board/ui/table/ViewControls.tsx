import { useRef, useState, type ReactNode } from 'react';
import { Button, Select, cn } from '@ogonggo/ui';
import {
  PROPERTY_TYPES,
  type FilterOperator,
  type PropertyType,
  type SalesTableFilter,
  type SalesTableSort,
  type SalesTableView,
  newId,
} from '@/entities/sales-table/model/types';
import {
  TITLE_KEY,
  operatorLabel,
  operatorNeedsValue,
  operatorsOf,
  type TableColumn,
} from '../../model/table';
import { MenuButton, Popover } from './Popover';

const SMALL_SELECT = 'h-8 px-2 text-[13px]';
const SMALL_INPUT =
  'h-8 rounded-md border border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500';

/** 위 막대의 버튼 하나와 그 창. 조건이 걸려 있으면 파란 글자로 수를 보인다(필터 드롭다운과 같은 규칙). */
function ToolbarButton({
  label,
  count,
  children,
  panelClassName,
}: {
  label: string;
  count?: number;
  children: (close: () => void) => ReactNode;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'h-8 rounded-md px-2.5 text-[13px] transition-colors hover:bg-gray-100',
          count ? 'bg-blue-50 font-semibold text-blue-600' : 'text-gray-600',
        )}
      >
        {label}
        {count ? ` ${count}` : ''}
      </button>
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)} className={panelClassName}>
          {children(() => setOpen(false))}
        </Popover>
      ) : null}
    </>
  );
}

/** 필터 값 입력. 컬럼 타입에 맞는 칸을 보인다. */
function FilterValueInput({
  column,
  filter,
  onChange,
}: {
  column: TableColumn;
  filter: SalesTableFilter;
  onChange: (value: string) => void;
}) {
  if (!operatorNeedsValue(filter.operator)) return null;
  if (column.type === 'select' || column.type === 'multiSelect') {
    return (
      <Select
        aria-label="값"
        options={[
          { value: '', label: '선택지 고르기' },
          ...(column.options ?? []).map((option) => ({ value: option.id, label: option.name })),
        ]}
        value={filter.value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        className={cn(SMALL_SELECT, 'w-36')}
      />
    );
  }
  return (
    <input
      aria-label="값"
      type={column.type === 'number' ? 'number' : column.type === 'date' ? 'date' : 'text'}
      value={filter.value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      placeholder="값"
      className={cn(SMALL_INPUT, 'w-36')}
    />
  );
}

/**
 * 목록 표 위 막대. 필터·정렬·속성(숨기기·순서)·컬럼 추가. 바꾸는 즉시 표 문서에 저장되어 팀 모두에게 같은 뷰로 보인다.
 */
export function ViewControls({
  columns,
  view,
  onViewChange,
  onAddProperty,
}: {
  /** 뷰 순서대로 놓인 모든 컬럼(숨긴 것 포함). */
  columns: TableColumn[];
  view: SalesTableView;
  onViewChange: (view: SalesTableView) => void;
  onAddProperty: (name: string, type: PropertyType) => void;
}) {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const columnChoices = columns.map((column) => ({ value: column.key, label: column.name }));
  const filters = view.filters.filter((filter) => byKey.has(filter.key));
  const sorts = view.sorts.filter((sort) => byKey.has(sort.key));
  const hiddenCount = view.hidden.filter((key) => byKey.has(key)).length;

  const setFilter = (id: string, patch: Partial<SalesTableFilter>) =>
    onViewChange({
      ...view,
      filters: view.filters.map((filter) => (filter.id === id ? { ...filter, ...patch } : filter)),
    });
  const setSort = (index: number, patch: Partial<SalesTableSort>) =>
    onViewChange({
      ...view,
      sorts: sorts.map((sort, at) => (at === index ? { ...sort, ...patch } : sort)),
    });
  const order = columns.map((column) => column.key);
  const move = (key: string, offset: -1 | 1) => {
    const from = order.indexOf(key);
    const to = from + offset;
    // 제목 칸은 늘 맨 앞이라 그 자리로는 옮기지 않는다.
    if (to < 1 || to >= order.length) return;
    const next = order.filter((item) => item !== key);
    next.splice(to, 0, key);
    onViewChange({ ...view, order: next });
  };
  const toggleHidden = (key: string) =>
    onViewChange({
      ...view,
      hidden: view.hidden.includes(key)
        ? view.hidden.filter((item) => item !== key)
        : [...view.hidden, key],
    });

  return (
    <div className="flex flex-wrap items-center gap-1">
      <ToolbarButton label="필터" count={filters.length} panelClassName="w-[34rem]">
        {() => (
          <div className="flex flex-col gap-2">
            {filters.length === 0 ? (
              <p className="px-1 text-xs text-gray-500">
                조건이 없어요. 조건은 모두 맞아야 보여요.
              </p>
            ) : null}
            {filters.map((filter) => {
              const column = byKey.get(filter.key);
              if (!column) return null;
              return (
                <div key={filter.id} className="flex items-center gap-1.5">
                  <Select
                    aria-label="컬럼"
                    options={columnChoices}
                    value={filter.key}
                    onChange={(event) => {
                      const next = byKey.get(event.target.value);
                      if (next) {
                        setFilter(filter.id, {
                          key: next.key,
                          operator: operatorsOf(next.type)[0],
                          value: undefined,
                        });
                      }
                    }}
                    className={cn(SMALL_SELECT, 'w-32')}
                  />
                  <Select
                    aria-label="조건"
                    options={operatorsOf(column.type).map((operator) => ({
                      value: operator,
                      label: operatorLabel(operator),
                    }))}
                    value={filter.operator}
                    onChange={(event) =>
                      setFilter(filter.id, { operator: event.target.value as FilterOperator })
                    }
                    className={cn(SMALL_SELECT, 'w-32')}
                  />
                  <FilterValueInput
                    column={column}
                    filter={filter}
                    onChange={(value) => setFilter(filter.id, { value })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onViewChange({
                        ...view,
                        filters: view.filters.filter((item) => item.id !== filter.id),
                      })
                    }
                    className="ml-auto rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
                  >
                    삭제
                  </button>
                </div>
              );
            })}
            <MenuButton
              onClick={() =>
                onViewChange({
                  ...view,
                  filters: [
                    ...view.filters,
                    { id: newId('f'), key: TITLE_KEY, operator: 'contains' },
                  ],
                })
              }
            >
              <span className="text-gray-500">+ 필터 추가</span>
            </MenuButton>
          </div>
        )}
      </ToolbarButton>

      <ToolbarButton label="정렬" count={sorts.length} panelClassName="w-96">
        {() => (
          <div className="flex flex-col gap-2">
            {sorts.length === 0 ? (
              <p className="px-1 text-xs text-gray-500">
                정렬이 없으면 다음 예정일이 가까운 순이에요.
              </p>
            ) : null}
            {sorts.map((sort, index) => (
              <div key={`${sort.key}-${index}`} className="flex items-center gap-1.5">
                <Select
                  aria-label="컬럼"
                  options={columnChoices}
                  value={sort.key}
                  onChange={(event) => setSort(index, { key: event.target.value })}
                  className={cn(SMALL_SELECT, 'w-36')}
                />
                <Select
                  aria-label="방향"
                  options={[
                    { value: 'asc', label: '오름차순' },
                    { value: 'desc', label: '내림차순' },
                  ]}
                  value={sort.direction}
                  onChange={(event) =>
                    setSort(index, { direction: event.target.value as SalesTableSort['direction'] })
                  }
                  className={cn(SMALL_SELECT, 'w-28')}
                />
                <button
                  type="button"
                  onClick={() =>
                    onViewChange({ ...view, sorts: sorts.filter((_, at) => at !== index) })
                  }
                  className="ml-auto rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
                >
                  삭제
                </button>
              </div>
            ))}
            <MenuButton
              onClick={() =>
                onViewChange({
                  ...view,
                  sorts: [...sorts, { key: TITLE_KEY, direction: 'asc' }],
                })
              }
            >
              <span className="text-gray-500">+ 정렬 추가</span>
            </MenuButton>
          </div>
        )}
      </ToolbarButton>

      <ToolbarButton label="숨기기" count={hiddenCount} panelClassName="w-72">
        {() => (
          <ul className="flex flex-col">
            {columns.map((column, index) => {
              const fixed = column.key === TITLE_KEY;
              return (
                <li
                  key={column.key}
                  className="flex items-center gap-2 rounded px-1 py-1 hover:bg-gray-50"
                >
                  <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={!view.hidden.includes(column.key)}
                      disabled={fixed}
                      onChange={() => toggleHidden(column.key)}
                      className="size-4 accent-blue-600"
                    />
                    <span className="truncate">{column.name}</span>
                    {fixed ? <span className="text-xs text-gray-400">고정</span> : null}
                  </label>
                  {fixed ? null : (
                    <span className="flex shrink-0 gap-0.5">
                      <button
                        type="button"
                        aria-label={`${column.name} 위로`}
                        disabled={index <= 1}
                        onClick={() => move(column.key, -1)}
                        className="rounded px-1.5 text-xs text-gray-500 hover:bg-gray-200 disabled:opacity-30"
                      >
                        위
                      </button>
                      <button
                        type="button"
                        aria-label={`${column.name} 아래로`}
                        disabled={index === columns.length - 1}
                        onClick={() => move(column.key, 1)}
                        className="rounded px-1.5 text-xs text-gray-500 hover:bg-gray-200 disabled:opacity-30"
                      >
                        아래
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </ToolbarButton>

      <ToolbarButton label="+ 컬럼" panelClassName="w-72">
        {(close) => (
          <AddPropertyForm
            onAdd={(name, type) => {
              onAddProperty(name, type);
              close();
            }}
          />
        )}
      </ToolbarButton>
    </div>
  );
}

function AddPropertyForm({ onAdd }: { onAdd: (name: string, type: PropertyType) => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<PropertyType>('text');
  const submit = () => {
    if (name.trim()) onAdd(name.trim(), type);
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <input
        autoFocus
        aria-label="컬럼 이름"
        value={name}
        maxLength={50}
        onChange={(event) => setName(event.target.value)}
        placeholder="컬럼 이름"
        className={SMALL_INPUT}
      />
      <Select
        aria-label="타입"
        options={PROPERTY_TYPES.map((item) => ({ value: item.value, label: item.label }))}
        value={type}
        onChange={(event) => setType(event.target.value as PropertyType)}
        className={SMALL_SELECT}
      />
      <Button type="submit" size="sm" disabled={!name.trim()}>
        추가
      </Button>
    </form>
  );
}
