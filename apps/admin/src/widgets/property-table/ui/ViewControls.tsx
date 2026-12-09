import { useRef, useState, type ReactNode } from 'react';
import { Select, cn } from '@ogonggo/ui';
import {
  type FilterOperator,
  type SalesTableFilter,
  type SalesTableSort,
  type SalesTableView,
  newId,
} from '@/entities/sales-table/model/types';
import {
  DEFAULT_VIEW,
  isCustomizedView,
  isHidden,
  operatorLabel,
  operatorNeedsValue,
  operatorsOf,
  setHidden,
} from '@/entities/sales-table/model/table';
import type { PropertyColumn } from '@/entities/sales-table/model/value';
import { MenuButton, Popover } from '@/shared/ui/Popover';

const SMALL_SELECT = 'h-8 px-2 text-[13px]';
const SMALL_INPUT =
  'h-8 rounded-md border border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500';

/** 버튼 하나와 그 아래 창. 버튼 모양은 부르는 쪽이 정한다. */
function WithPopover({
  trigger,
  children,
  panelClassName,
}: {
  trigger: (toggle: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  return (
    <>
      <span ref={anchor} className="inline-flex">
        {trigger(() => setOpen((current) => !current))}
      </span>
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)} className={panelClassName}>
          {children(() => setOpen(false))}
        </Popover>
      ) : null}
    </>
  );
}

/** 노션 뷰 막대의 글자 버튼. 조건이 걸려 있으면 파랗게 둔다. */
function TextButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'h-7 rounded px-2 text-sm transition-colors hover:bg-gray-100',
        active ? 'text-blue-600' : 'text-gray-500',
      )}
    >
      {label}
    </button>
  );
}

/** 칩 모양 버튼. 걸린 정렬·필터를 표 위에 한 줄로 보인다. */
const PILL =
  'h-6 max-w-72 truncate rounded-full border border-blue-200 bg-blue-50 px-2.5 text-xs text-blue-700 hover:bg-blue-100';

/** 필터 줄 하나. 뷰 막대의 필터 창과 필터 칩의 창이 함께 쓴다. */
function FilterEditor({
  filter,
  columns,
  onChange,
  onRemove,
}: {
  filter: SalesTableFilter;
  columns: PropertyColumn[];
  onChange: (patch: Partial<SalesTableFilter>) => void;
  onRemove: () => void;
}) {
  const column = columns.find((item) => item.key === filter.key);
  if (!column) return null;
  const choice = column.type === 'SELECT' || column.type === 'MULTI_SELECT';
  return (
    <div className="flex items-center gap-1.5">
      <Select
        aria-label="속성"
        options={columns.map((item) => ({ value: item.key, label: item.name }))}
        value={filter.key}
        onChange={(event) => {
          const next = columns.find((item) => item.key === event.target.value);
          if (next) {
            onChange({ key: next.key, operator: operatorsOf(next.type)[0], value: undefined });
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
        onChange={(event) => onChange({ operator: event.target.value as FilterOperator })}
        className={cn(SMALL_SELECT, 'w-32')}
      />
      {!operatorNeedsValue(filter.operator) ? null : choice ? (
        <Select
          aria-label="값"
          options={[
            { value: '', label: '옵션 고르기' },
            ...(column.options ?? []).map((option) => ({ value: option.id, label: option.name })),
          ]}
          value={filter.value ?? ''}
          onChange={(event) => onChange({ value: event.target.value })}
          className={cn(SMALL_SELECT, 'w-36')}
        />
      ) : (
        <input
          aria-label="값"
          type={column.type === 'NUMBER' ? 'number' : column.type === 'DATE' ? 'date' : 'text'}
          value={filter.value ?? ''}
          onChange={(event) => onChange({ value: event.target.value })}
          placeholder="값 입력"
          className={cn(SMALL_INPUT, 'w-36')}
        />
      )}
      <button
        type="button"
        onClick={onRemove}
        className="ml-auto rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
      >
        삭제
      </button>
    </div>
  );
}

/** 칩에 적을 필터 요약. `우선순위: 높음`, `회사명: 포함 랩` 같은 모양이다. */
function filterSummary(filter: SalesTableFilter, column: PropertyColumn): string {
  if (!operatorNeedsValue(filter.operator)) {
    return `${column.name}: ${operatorLabel(filter.operator)}`;
  }
  if (!filter.value) return column.name;
  const option = column.options?.find((item) => item.id === filter.value);
  const value = option?.name ?? filter.value;
  return `${column.name}: ${operatorLabel(filter.operator)} ${value}`;
}

/**
 * 노션식 표 위 뷰 막대(노션과 같은 배치). 오른쪽에 필터·정렬·숨기기 글자 버튼이 있고, 조건이 걸리면 아래 줄에 정렬·필터 칩이
 * 생긴다. 칩을 누르면 그 조건만 고치는 창이 뜬다. 바꾸는 즉시 표 문서에 저장되어 팀 모두에게 같은 뷰로 보인다.
 */
export function ViewControls({
  columns,
  titleKey,
  defaultOrderHint,
  view,
  onViewChange,
  summary,
}: {
  /** 뷰 순서대로 놓인 모든 컬럼(숨긴 것 포함). */
  columns: (PropertyColumn & { defaultHidden?: boolean })[];
  /** 늘 맨 앞에 고정되는 행 이름 칸. 새 필터·정렬의 기본 컬럼이다. */
  titleKey: string;
  /** 정렬이 없을 때 표의 순서. 정렬 창에 적는다. */
  defaultOrderHint: string;
  view: SalesTableView;
  onViewChange: (view: SalesTableView) => void;
  /** 왼쪽에 둘 건수·저장 중 표시. */
  summary: ReactNode;
}) {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const filters = view.filters.filter((filter) => byKey.has(filter.key));
  const sorts = view.sorts.filter((sort) => byKey.has(sort.key));
  const hiddenCount = columns.filter((column) => isHidden(view, column)).length;
  const firstSort = sorts[0];

  const setFilter = (id: string, patch: Partial<SalesTableFilter>) =>
    onViewChange({
      ...view,
      filters: view.filters.map((filter) => (filter.id === id ? { ...filter, ...patch } : filter)),
    });
  const removeFilter = (id: string) =>
    onViewChange({ ...view, filters: view.filters.filter((filter) => filter.id !== id) });
  const addFilter = () =>
    onViewChange({
      ...view,
      filters: [...view.filters, { id: newId('f'), key: titleKey, operator: 'contains' }],
    });
  const setSort = (index: number, patch: Partial<SalesTableSort>) =>
    onViewChange({
      ...view,
      sorts: sorts.map((sort, at) => (at === index ? { ...sort, ...patch } : sort)),
    });
  const order = columns.map((column) => column.key);
  const move = (key: string, offset: -1 | 1) => {
    const to = order.indexOf(key) + offset;
    // 제목 칸은 늘 맨 앞이라 그 자리로는 옮기지 않는다.
    if (to < 1 || to >= order.length) return;
    const next = order.filter((item) => item !== key);
    next.splice(to, 0, key);
    onViewChange({ ...view, order: next });
  };
  const toggleHidden = (column: (typeof columns)[number]) =>
    onViewChange(setHidden(view, column, !isHidden(view, column)));

  const filterPanel = () => (
    <div className="flex flex-col gap-2">
      {filters.length === 0 ? (
        <p className="px-1 text-xs text-gray-500">조건이 없어요. 조건은 모두 맞아야 보여요.</p>
      ) : null}
      {filters.map((filter) => (
        <FilterEditor
          key={filter.id}
          filter={filter}
          columns={columns}
          onChange={(patch) => setFilter(filter.id, patch)}
          onRemove={() => removeFilter(filter.id)}
        />
      ))}
      <MenuButton onClick={addFilter}>
        <span className="text-gray-500">+ 필터 추가</span>
      </MenuButton>
    </div>
  );

  const sortPanel = () => (
    <div className="flex flex-col gap-2">
      {sorts.length === 0 ? <p className="px-1 text-xs text-gray-500">{defaultOrderHint}</p> : null}
      {sorts.map((sort, index) => (
        <div key={`${sort.key}-${index}`} className="flex items-center gap-1.5">
          <Select
            aria-label="속성"
            options={columns.map((column) => ({ value: column.key, label: column.name }))}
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
            onClick={() => onViewChange({ ...view, sorts: sorts.filter((_, at) => at !== index) })}
            className="ml-auto rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
          >
            삭제
          </button>
        </div>
      ))}
      <MenuButton
        onClick={() =>
          onViewChange({ ...view, sorts: [...sorts, { key: titleKey, direction: 'asc' }] })
        }
      >
        <span className="text-gray-500">+ 정렬 추가</span>
      </MenuButton>
    </div>
  );

  return (
    <div className="mb-1 flex flex-col">
      <div className="flex items-center gap-1 border-b border-gray-200 pb-1">
        <span className="px-1 text-sm font-medium text-gray-900">표</span>
        <span className="text-xs text-gray-400">{summary}</span>
        <span className="flex-1" />
        <WithPopover
          panelClassName="w-[34rem]"
          trigger={(toggle) => (
            <TextButton label="필터" active={filters.length > 0} onClick={toggle} />
          )}
        >
          {filterPanel}
        </WithPopover>
        <WithPopover
          panelClassName="w-96"
          trigger={(toggle) => (
            <TextButton label="정렬" active={sorts.length > 0} onClick={toggle} />
          )}
        >
          {sortPanel}
        </WithPopover>
        <WithPopover
          panelClassName="w-72"
          trigger={(toggle) => (
            <TextButton
              label={hiddenCount > 0 ? `숨김 ${hiddenCount}` : '숨기기'}
              active={hiddenCount > 0}
              onClick={toggle}
            />
          )}
        >
          {() => (
            <ul className="flex flex-col">
              <li className="px-1 pb-1 text-xs text-gray-500">표에 보일 속성과 순서</li>
              {columns.map((column, index) => {
                const fixed = column.key === titleKey;
                return (
                  <li
                    key={column.key}
                    className="flex items-center gap-2 rounded px-1 py-1 hover:bg-gray-50"
                  >
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        checked={!isHidden(view, column)}
                        disabled={fixed}
                        onChange={() => toggleHidden(column)}
                        className="size-4 accent-blue-600"
                      />
                      <span className={cn('truncate', !column.editable && 'text-gray-400')}>
                        {column.name}
                      </span>
                      {fixed ? <span className="text-xs text-gray-400">고정</span> : null}
                      {column.defaultHidden ? (
                        <span className="shrink-0 text-xs text-gray-400">다른 표</span>
                      ) : null}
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
        </WithPopover>
        {isCustomizedView(view) ? (
          <WithPopover
            panelClassName="w-72"
            trigger={(toggle) => <TextButton label="초기화" onClick={toggle} />}
          >
            {(close) => (
              <div className="flex flex-col gap-2 p-1">
                <p className="text-[13px] text-gray-700">
                  보기(순서·숨김·정렬·필터·폭)를 기본값으로 되돌려요. 팀 모두의 보기가 바뀌어요.
                </p>
                <p className="text-xs text-gray-500">
                  만든 속성과 적은 값은 지우지 않아요. 다른 표에서 가져온 칸은 다시 숨겨져요.
                </p>
                <MenuButton
                  onClick={() => {
                    onViewChange(DEFAULT_VIEW);
                    close();
                  }}
                >
                  <span className="text-blue-600">기본 보기로 되돌리기</span>
                </MenuButton>
              </div>
            )}
          </WithPopover>
        ) : null}
      </div>

      {filters.length > 0 || firstSort ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 py-1.5">
          {firstSort ? (
            <WithPopover
              panelClassName="w-96"
              trigger={(toggle) => (
                <button type="button" onClick={toggle} className={PILL}>
                  정렬: {byKey.get(firstSort.key)?.name}{' '}
                  {firstSort.direction === 'desc' ? '내림차순' : '오름차순'}
                  {sorts.length > 1 ? ` 외 ${sorts.length - 1}` : ''}
                </button>
              )}
            >
              {sortPanel}
            </WithPopover>
          ) : null}
          {firstSort && filters.length > 0 ? <span className="mx-1 h-4 w-px bg-gray-200" /> : null}
          {filters.map((filter) => {
            const column = byKey.get(filter.key);
            if (!column) return null;
            return (
              <WithPopover
                key={filter.id}
                panelClassName="w-[34rem]"
                trigger={(toggle) => (
                  <button type="button" onClick={toggle} className={PILL}>
                    {filterSummary(filter, column)}
                  </button>
                )}
              >
                {() => (
                  <FilterEditor
                    filter={filter}
                    columns={columns}
                    onChange={(patch) => setFilter(filter.id, patch)}
                    onRemove={() => removeFilter(filter.id)}
                  />
                )}
              </WithPopover>
            );
          })}
          {filters.length > 0 ? (
            <button
              type="button"
              onClick={addFilter}
              className="h-6 rounded px-2 text-xs text-gray-500 hover:bg-gray-100"
            >
              + 필터 추가
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
