import type {
  FilterOperator,
  PropertyOption,
  PropertyType,
  SalesTableFilter,
  SalesTableProperty,
  SalesTableSort,
  SalesTableView,
} from '@/entities/sales-table/model/types';
import { type BoardLead, sortByNextAction } from './board';

/**
 * 목록 표(노션식)의 컬럼·필터·정렬. 화면과 떼어 둔 순수 함수다.
 *
 * 컬럼은 둘이다. 기본 컬럼은 보드 카드의 칸이고, 사용자 컬럼은 표 문서의 `properties` 로 행의 `customFields` 를 읽는다.
 * 둘 다 같은 타입 체계(텍스트·숫자·날짜·선택·다중 선택·체크박스·URL)로 값을 꺼내서 필터·정렬이 컬럼 출처를 가리지 않는다.
 * 기본 컬럼 중 메모·계약에서 계산되는 칸(최근 상황, 다음 예정, 컨택 기록 등)은 노션의 롤업처럼 읽기만 한다.
 *
 * 첫 연락 수단은 기본 컬럼에 두지 않는다(2026-12-08 사용자 요청으로 세일즈 화면에서 숨김). 값은 서버에 그대로 남아 있다.
 */

export type CellValue = string | number | boolean | string[] | null;

export interface TableColumn {
  key: string;
  name: string;
  type: PropertyType;
  builtIn: boolean;
  editable: boolean;
  /** 선택·다중 선택의 선택지. 순서가 정렬 순서다. */
  options?: PropertyOption[];
  value: (row: BoardLead) => CellValue;
}

/** 늘 맨 앞에 고정되고 숨길 수 없는 컬럼(노션의 제목 칸). */
export const TITLE_KEY = 'companyName';

const text = (value: string | null | undefined) => (value ? value : null);

/** 기본 컬럼. 선택 칸의 선택지는 서버 옵션이라 화면이 넘긴다. */
export function builtInColumns(choices: {
  kinds: PropertyOption[];
  stages: PropertyOption[];
  categories: PropertyOption[];
  managers: PropertyOption[];
}): TableColumn[] {
  const column = (
    key: string,
    name: string,
    type: PropertyType,
    editable: boolean,
    value: TableColumn['value'],
    options?: PropertyOption[],
  ): TableColumn => ({ key, name, type, builtIn: true, editable, value, options });
  return [
    column(TITLE_KEY, '회사명', 'text', true, (row) => row.companyName),
    column('name', '이름', 'text', true, (row) => text(row.name)),
    column('title', '직함', 'text', true, (row) => text(row.title)),
    column('kind', '구분', 'select', true, (row) => row.kind, choices.kinds),
    column('stage', '단계', 'select', true, (row) => String(row.stage.id), choices.stages),
    column(
      'category',
      '카테고리',
      'select',
      true,
      (row) => (row.category ? String(row.category.id) : null),
      choices.categories,
    ),
    column(
      'manager',
      '담당자',
      'select',
      true,
      (row) => (row.manager ? String(row.manager.userId) : null),
      choices.managers,
    ),
    column('latestNote', '최근 상황', 'text', false, (row) => text(row.latestNote?.content)),
    column('scheduledNote', '다음 예정', 'date', false, (row) => text(row.scheduledNote?.date)),
    column('recordCount', '컨택 기록', 'number', false, (row) => row.recordCount),
    column('lastContactedDate', '마지막 컨택', 'date', false, (row) => text(row.lastContactedDate)),
    column('contract', '대표 계약', 'text', false, (row) => text(row.contract?.recruitmentTitle)),
    column('memberLinked', '오공고 가입', 'checkbox', false, (row) => row.memberLinked),
    column('registeredAt', '등록일', 'date', false, (row) => row.registeredAt.slice(0, 10)),
  ];
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 사용자 컬럼 값. JSON 이라 아무 모양이나 올 수 있어 타입에 맞지 않으면 빈 값으로 본다. 지운 선택지도 빈 값이다. */
export function customValue(property: SalesTableProperty, raw: unknown): CellValue {
  const optionIds = new Set(property.options?.map((option) => option.id));
  switch (property.type) {
    case 'text':
    case 'url':
      return typeof raw === 'string' && raw ? raw : null;
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    case 'date':
      return typeof raw === 'string' && DATE_PATTERN.test(raw) ? raw : null;
    case 'select':
      return typeof raw === 'string' && optionIds.has(raw) ? raw : null;
    case 'multiSelect': {
      const ids = Array.isArray(raw) ? raw.filter((id) => optionIds.has(id)) : [];
      return ids.length > 0 ? ids : null;
    }
    case 'checkbox':
      return raw === true;
  }
}

export function customColumns(properties: SalesTableProperty[]): TableColumn[] {
  return properties.map((property) => ({
    key: property.id,
    name: property.name,
    type: property.type,
    builtIn: false,
    editable: true,
    options: property.options ?? [],
    value: (row) => customValue(property, row.customFields?.[property.id]),
  }));
}

/** 뷰의 순서대로 놓는다. 순서에 없는 컬럼은 원래 순서로 뒤에 붙고, 제목 칸은 늘 맨 앞이다. */
export function orderColumns(columns: TableColumn[], view: SalesTableView): TableColumn[] {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const ordered = view.order.flatMap((key) => byKey.get(key) ?? []);
  const rest = columns.filter((column) => !view.order.includes(column.key));
  const all = [...ordered, ...rest];
  return [
    ...all.filter((column) => column.key === TITLE_KEY),
    ...all.filter((column) => column.key !== TITLE_KEY),
  ];
}

export const isEmptyValue = (value: CellValue) =>
  value === null || value === '' || (Array.isArray(value) && value.length === 0);

const OPERATOR_LABELS: Record<FilterOperator, string> = {
  contains: '포함',
  notContains: '포함하지 않음',
  is: '같음',
  isNot: '같지 않음',
  isEmpty: '비어 있음',
  isNotEmpty: '비어 있지 않음',
  gt: '보다 큼',
  lt: '보다 작음',
  before: '이전',
  after: '이후',
  checked: '체크됨',
  unchecked: '체크 안 됨',
};

export const operatorLabel = (operator: FilterOperator) => OPERATOR_LABELS[operator];

/** 타입마다 고를 수 있는 연산자. 첫 번째가 새 필터의 기본값이다. */
export function operatorsOf(type: PropertyType): [FilterOperator, ...FilterOperator[]] {
  switch (type) {
    case 'text':
    case 'url':
      return ['contains', 'notContains', 'is', 'isNot', 'isEmpty', 'isNotEmpty'];
    case 'number':
      return ['is', 'isNot', 'gt', 'lt', 'isEmpty', 'isNotEmpty'];
    case 'date':
      return ['is', 'before', 'after', 'isEmpty', 'isNotEmpty'];
    case 'select':
      return ['is', 'isNot', 'isEmpty', 'isNotEmpty'];
    case 'multiSelect':
      return ['contains', 'notContains', 'isEmpty', 'isNotEmpty'];
    case 'checkbox':
      return ['checked', 'unchecked'];
  }
}

/** 값을 적을 필요가 없는 연산자. */
export const operatorNeedsValue = (operator: FilterOperator) =>
  !['isEmpty', 'isNotEmpty', 'checked', 'unchecked'].includes(operator);

/** 필터 하나가 행에 맞는지. 값을 아직 적지 않은 필터는 거르지 않는다(노션과 같다). */
export function matches(column: TableColumn, filter: SalesTableFilter, row: BoardLead): boolean {
  const value = column.value(row);
  const { operator } = filter;
  if (operator === 'isEmpty') return isEmptyValue(value);
  if (operator === 'isNotEmpty') return !isEmptyValue(value);
  if (operator === 'checked') return value === true;
  if (operator === 'unchecked') return value !== true;
  const target = filter.value?.trim() ?? '';
  if (!target) return true;
  if (column.type === 'multiSelect') {
    const has = Array.isArray(value) && value.includes(target);
    return operator === 'contains' ? has : !has;
  }
  if (column.type === 'number') {
    const number = Number(target);
    if (!Number.isFinite(number)) return true;
    if (typeof value !== 'number') return operator === 'isNot';
    if (operator === 'gt') return value > number;
    if (operator === 'lt') return value < number;
    return operator === 'is' ? value === number : value !== number;
  }
  const textValue = typeof value === 'string' ? value : '';
  switch (operator) {
    case 'contains':
      return textValue.toLowerCase().includes(target.toLowerCase());
    case 'notContains':
      return !textValue.toLowerCase().includes(target.toLowerCase());
    case 'is':
      return textValue === target;
    case 'isNot':
      return textValue !== target;
    case 'before':
      return textValue !== '' && textValue < target;
    case 'after':
      return textValue !== '' && textValue > target;
    default:
      return true;
  }
}

/** 두 값 비교(오름차순). 빈 값은 방향과 상관없이 늘 뒤에 두려고 부르는 쪽이 따로 다룬다. */
function compareValues(column: TableColumn, a: CellValue, b: CellValue): number {
  if (column.type === 'select' || column.type === 'multiSelect') {
    const rank = (value: CellValue) => {
      const id = Array.isArray(value) ? value[0] : value;
      return column.options?.findIndex((option) => option.id === id) ?? -1;
    };
    return rank(a) - rank(b);
  }
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), 'ko');
}

/**
 * 필터를 모두 건 뒤 정렬한다. 정렬이 없으면 다음 액션일이 가까운 순(보드의 기본)이다. 정렬 기준이 여럿이면 앞의 것부터
 * 보고, 모두 같으면 기본 순서를 지킨다.
 */
export function applyView(
  rows: BoardLead[],
  columns: TableColumn[],
  view: SalesTableView,
): BoardLead[] {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const filtered = rows.filter((row) =>
    view.filters.every((filter) => {
      const column = byKey.get(filter.key);
      return !column || matches(column, filter, row);
    }),
  );
  const base = sortByNextAction(filtered);
  const sorts = view.sorts.flatMap((sort) => {
    const column = byKey.get(sort.key);
    return column ? [{ column, sort }] : [];
  });
  if (sorts.length === 0) return base;
  const position = new Map(base.map((row, index) => [row.id, index]));
  return [...base].sort((a, b) => {
    for (const { column, sort } of sorts) {
      const result = compareSorted(column, sort, a, b);
      if (result !== 0) return result;
    }
    return (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0);
  });
}

function compareSorted(
  column: TableColumn,
  sort: SalesTableSort,
  a: BoardLead,
  b: BoardLead,
): number {
  const left = column.value(a);
  const right = column.value(b);
  const leftEmpty = isEmptyValue(left);
  const rightEmpty = isEmptyValue(right);
  if (leftEmpty || rightEmpty) return Number(leftEmpty) - Number(rightEmpty);
  const result = compareValues(column, left, right);
  return sort.direction === 'asc' ? result : -result;
}
