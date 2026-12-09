import type {
  CustomFields,
  FilterOperator,
  PropertyType,
  SalesTableFilter,
  SalesTableProperty,
  SalesTableSort,
  SalesTableView,
} from './types';
import {
  type CellValue,
  type PropertyColumn,
  customValue,
  isEmptyValue,
  propertyColumn,
} from './value';

/**
 * 노션식 표의 컬럼·필터·정렬. 화면과 떼어 둔 순수 함수이고, 어떤 행을 그리는지는 모른다. 세일즈 보드 목록 표(리드 행)와
 * 매출 표(매출 기록 행)가 함께 쓴다.
 *
 * 컬럼은 둘이다. 기본 컬럼은 행의 고정 칸이고, 사용자 컬럼은 표 문서의 `properties` 로 행의 `customFields` 를 읽는다.
 * 둘 다 같은 타입 체계(텍스트·숫자·날짜·선택·다중 선택·체크박스·URL)로 값을 꺼내서 필터·정렬이 컬럼 출처를 가리지 않는다.
 */

export interface TableColumn<Row> extends PropertyColumn {
  builtIn: boolean;
  value: (row: Row) => CellValue;
  /** 컬럼은 고칠 수 있어도 그 행에서는 읽기만 하는 칸(매출 표의 광고상품 금액). 회색으로 둔다. */
  readOnly?: (row: Row) => boolean;
  /** 기본 폭(px). 없으면 타입별 기본 폭이다. */
  width?: number;
}

/** 사용자 컬럼. 행의 사용자 정의 값을 어디서 읽는지만 부르는 쪽이 정한다. */
export function customColumns<Row>(
  properties: SalesTableProperty[],
  fieldsOf: (row: Row) => CustomFields,
): TableColumn<Row>[] {
  return properties.map((property) => ({
    ...propertyColumn(property),
    builtIn: false,
    value: (row) => customValue(property, fieldsOf(row)[property.id]),
  }));
}

/** 뷰의 순서대로 놓는다. 순서에 없는 컬럼은 원래 순서로 뒤에 붙고, 제목 칸은 늘 맨 앞이다. */
export function orderColumns<Column extends { key: string }>(
  columns: Column[],
  view: SalesTableView,
  titleKey: string,
): Column[] {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const ordered = view.order.flatMap((key) => byKey.get(key) ?? []);
  const rest = columns.filter((column) => !view.order.includes(column.key));
  const all = [...ordered, ...rest];
  return [
    ...all.filter((column) => column.key === titleKey),
    ...all.filter((column) => column.key !== titleKey),
  ];
}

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
    case 'TEXT':
    case 'URL':
      return ['contains', 'notContains', 'is', 'isNot', 'isEmpty', 'isNotEmpty'];
    case 'NUMBER':
      return ['is', 'isNot', 'gt', 'lt', 'isEmpty', 'isNotEmpty'];
    case 'DATE':
      return ['is', 'before', 'after', 'isEmpty', 'isNotEmpty'];
    case 'SELECT':
      return ['is', 'isNot', 'isEmpty', 'isNotEmpty'];
    case 'MULTI_SELECT':
      return ['contains', 'notContains', 'isEmpty', 'isNotEmpty'];
    case 'CHECKBOX':
      return ['checked', 'unchecked'];
  }
}

/** 값을 적을 필요가 없는 연산자. */
export const operatorNeedsValue = (operator: FilterOperator) =>
  !['isEmpty', 'isNotEmpty', 'checked', 'unchecked'].includes(operator);

/** 필터 하나가 행에 맞는지. 값을 아직 적지 않은 필터는 거르지 않는다(노션과 같다). */
export function matches<Row>(
  column: TableColumn<Row>,
  filter: SalesTableFilter,
  row: Row,
): boolean {
  const value = column.value(row);
  const { operator } = filter;
  if (operator === 'isEmpty') return isEmptyValue(value);
  if (operator === 'isNotEmpty') return !isEmptyValue(value);
  if (operator === 'checked') return value === true;
  if (operator === 'unchecked') return value !== true;
  const target = filter.value?.trim() ?? '';
  if (!target) return true;
  if (column.type === 'MULTI_SELECT') {
    const has = Array.isArray(value) && value.includes(target);
    return operator === 'contains' ? has : !has;
  }
  if (column.type === 'NUMBER') {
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
function compareValues<Row>(column: TableColumn<Row>, a: CellValue, b: CellValue): number {
  if (column.type === 'SELECT' || column.type === 'MULTI_SELECT') {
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
 * 필터를 모두 건 뒤 정렬한다. 정렬이 없으면 `base` 의 순서(표마다 다른 기본 순서)다. 정렬 기준이 여럿이면 앞의 것부터
 * 보고, 모두 같으면 기본 순서를 지킨다.
 */
export function applyView<Row extends { id: number }>(
  rows: Row[],
  columns: TableColumn<Row>[],
  view: SalesTableView,
  base: (rows: Row[]) => Row[],
): Row[] {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const filtered = rows.filter((row) =>
    view.filters.every((filter) => {
      const column = byKey.get(filter.key);
      return !column || matches(column, filter, row);
    }),
  );
  const ordered = base(filtered);
  const sorts = view.sorts.flatMap((sort) => {
    const column = byKey.get(sort.key);
    return column ? [{ column, sort }] : [];
  });
  if (sorts.length === 0) return ordered;
  const position = new Map(ordered.map((row, index) => [row.id, index]));
  return [...ordered].sort((a, b) => {
    for (const { column, sort } of sorts) {
      const result = compareSorted(column, sort, a, b);
      if (result !== 0) return result;
    }
    return (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0);
  });
}

function compareSorted<Row>(
  column: TableColumn<Row>,
  sort: SalesTableSort,
  a: Row,
  b: Row,
): number {
  const left = column.value(a);
  const right = column.value(b);
  const leftEmpty = isEmptyValue(left);
  const rightEmpty = isEmptyValue(right);
  if (leftEmpty || rightEmpty) return Number(leftEmpty) - Number(rightEmpty);
  const result = compareValues(column, left, right);
  return sort.direction === 'asc' ? result : -result;
}
