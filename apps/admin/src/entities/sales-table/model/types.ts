/**
 * 세일즈 보드 목록 표(노션식)의 표 문서. 사용자가 만든 컬럼 정의와 팀이 함께 보는 뷰 설정을 JSON 한 덩어리로 읽고 저장한다
 * (`GET·PUT /api/v1/admin/sales-board/table`). 백엔드가 아직 없어 목(`packages/api/src/mocks/admin/salesTable.ts`)이
 * 계약이다. 생성 타입이 없어 여기서 손으로 적는다 — 백엔드가 생기면 생성 타입으로 바꾼다.
 */

export const PROPERTY_TYPES = [
  { value: 'text', label: '텍스트' },
  { value: 'number', label: '숫자' },
  { value: 'date', label: '날짜' },
  { value: 'select', label: '선택' },
  { value: 'multiSelect', label: '다중 선택' },
  { value: 'checkbox', label: '체크박스' },
  { value: 'url', label: 'URL' },
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number]['value'];

export const propertyTypeLabel = (type: PropertyType) =>
  PROPERTY_TYPES.find((item) => item.value === type)?.label ?? type;

/** 선택·다중 선택의 선택지. id 는 화면이 만들고, 행에는 이름이 아니라 id 가 저장된다(이름을 바꿔도 값이 남는다). */
export interface PropertyOption {
  id: string;
  name: string;
}

/** 사용자가 만든 컬럼. id 는 `c_` 로 시작해 기본 컬럼 키와 겹치지 않는다. */
export interface SalesTableProperty {
  id: string;
  name: string;
  type: PropertyType;
  options?: PropertyOption[];
}

export type SortDirection = 'asc' | 'desc';

export interface SalesTableSort {
  /** 기본 컬럼 키 또는 사용자 컬럼 id. */
  key: string;
  direction: SortDirection;
}

export type FilterOperator =
  | 'contains'
  | 'notContains'
  | 'is'
  | 'isNot'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'gt'
  | 'lt'
  | 'before'
  | 'after'
  | 'checked'
  | 'unchecked';

export interface SalesTableFilter {
  /** 필터 줄 식별자. 같은 컬럼에 조건을 여럿 걸 수 있어 따로 둔다. */
  id: string;
  key: string;
  operator: FilterOperator;
  /** 글자·숫자·날짜(`YYYY-MM-DD`)·선택지 id 를 모두 글자로 담는다. 비교가 필요 없는 연산자면 없다. */
  value?: string;
}

/** 팀이 함께 보는 뷰. 필터는 모두 맞아야(AND) 보인다. */
export interface SalesTableView {
  /** 컬럼 순서. 여기 없는 컬럼은 기본 순서대로 뒤에 붙는다. */
  order: string[];
  hidden: string[];
  sorts: SalesTableSort[];
  filters: SalesTableFilter[];
  /** 컬럼 폭(px). 머리 오른쪽 끝을 끌어 바꾼다. 없으면 타입별 기본 폭이다. */
  widths?: Record<string, number>;
}

export interface SalesTable {
  properties: SalesTableProperty[];
  view: SalesTableView;
}

/** 리드 한 행의 사용자 정의 값(`sales_lead.custom_fields`). 키는 컬럼 id 다. */
export type CustomFields = Record<string, unknown>;

export const EMPTY_TABLE: SalesTable = {
  properties: [],
  view: { order: [], hidden: [], sorts: [], filters: [] },
};

/** 컬럼·선택지·필터 줄의 새 id. 서버가 아니라 화면이 정한다. */
export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
