import {
  type AdminSalesBoardTablePropertyOptionResponse,
  type AdminSalesBoardTablePropertyResponse,
  type AdminSalesBoardTablePropertyResponseType,
  enumLabel,
  enumOptions,
} from '@ogonggo/api/src/admin';

/**
 * 세일즈 보드 목록 표(노션식)의 표 문서. 사용자가 만든 컬럼 정의와 팀이 함께 보는 뷰 설정을 한 덩어리로 읽고 저장한다
 * (`GET·PUT /api/v1/admin/sales-board/table`). 컬럼 정의는 생성 타입이고, 뷰는 서버가 모양을 정하지 않는 객체라
 * (`view: object`) 화면이 여기 `SalesTableView` 로 정하고 읽을 때 `parseView` 로 해석한다.
 */

/** 컬럼 타입(`SalesBoardTablePropertyType`). 선언 순서가 타입 고르기 순서다. */
export const PROPERTY_TYPES = enumOptions('SalesBoardTablePropertyType');

export type PropertyType = AdminSalesBoardTablePropertyResponseType;

export const propertyTypeLabel = (type: PropertyType) =>
  enumLabel('SalesBoardTablePropertyType', type);

/** 선택·다중 선택의 선택지. id 는 화면이 만들고, 행에는 이름이 아니라 id 가 저장된다(이름을 바꿔도 값이 남는다). */
export type PropertyOption = AdminSalesBoardTablePropertyOptionResponse;

/** 사용자가 만든 컬럼. id 는 `c_` 로 시작해 기본 컬럼 키와 겹치지 않는다. */
export type SalesTableProperty = AdminSalesBoardTablePropertyResponse;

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
  /**
   * 기본으로 숨긴 칸(다른 표에서 가져온 칸, `TableColumn.defaultHidden`) 중 켠 칸. 그런 칸은 `hidden` 이 아니라 여기 있을 때만
   * 보인다 — 새 교차 칸이 생겨도 기존 뷰에서 갑자기 나타나지 않는다.
   */
  shown?: string[];
  sorts: SalesTableSort[];
  filters: SalesTableFilter[];
  /** 컬럼 폭(px). 머리 오른쪽 끝을 끌어 바꾼다. 없으면 타입별 기본 폭이다. */
  widths?: Record<string, number>;
  /**
   * 딜 표 문서만 쓰는 커스텀 칸반 설정(`entities/sales-deal/model/kanban.ts` 가 해석한다). 표 뷰를 고치거나 초기화해도 남아야
   * 해서 여기서는 받은 그대로 들고 다닌다.
   */
  kanbans?: unknown[];
  /** 딜 표 문서만 쓰는 기본 칸반 설정(이름·칸 순서·숨김, 같은 파일이 해석한다). `kanbans` 와 같은 이유로 받은 그대로 들고 다닌다. */
  defaultKanban?: Record<string, unknown>;
  /** 딜 표 문서만 쓰는 캘린더 표시 설정(무엇을 숨길지, `entities/sales-deal/model/calendar.ts` 가 해석한다). 같은 이유로 그대로 든다. */
  calendar?: Record<string, unknown>;
  /**
   * 리드 표 문서만 쓰는 탭(구분)별 숨김(2026-12-17 사용자). 고객사 탭은 결제 정보, 리드 탭은 응답 여부를 보느라 보일 칸이 달라
   * 숨김·켬만 탭마다 따로 둔다. 순서·폭·정렬·필터는 공용이다. 탭 것이 없으면 위의 공용 `hidden`·`shown` 을 이어받는다
   * (`widgets/sales-lead-table/model/table.ts`).
   */
  byKind?: Partial<Record<SalesTableKind, SalesTableHiding>>;
}

/** 리드 표의 탭(구분). */
export type SalesTableKind = 'LEAD' | 'CUSTOMER';

/** 탭 하나의 숨김. 뜻은 뷰의 `hidden`·`shown` 과 같다. */
export interface SalesTableHiding {
  hidden: string[];
  shown?: string[];
}

export interface SalesTable {
  properties: SalesTableProperty[];
  view: SalesTableView;
}

/** 리드 한 행의 사용자 정의 값(`customFields`). 키는 컬럼 id 다. */
export type CustomFields = Record<string, unknown>;

const EMPTY_VIEW: SalesTableView = { order: [], hidden: [], sorts: [], filters: [] };

export const EMPTY_TABLE: SalesTable = { properties: [], view: EMPTY_VIEW };

const FILTER_OPERATORS = new Set<string>([
  'contains',
  'notContains',
  'is',
  'isNot',
  'isEmpty',
  'isNotEmpty',
  'gt',
  'lt',
  'before',
  'after',
  'checked',
  'unchecked',
] satisfies FilterOperator[]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const arrayOf = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : []);

const strings = (value: unknown) =>
  arrayOf(value).filter((item): item is string => typeof item === 'string');

/**
 * 서버의 뷰(저장한 적이 없으면 `{}`)를 화면의 뷰로. 서버는 모양을 보지 않으므로 없는 키는 기본값, 모양이 틀린 칸은 버린다.
 */
export function parseView(raw: unknown): SalesTableView {
  if (!isRecord(raw)) return EMPTY_VIEW;
  const sorts = arrayOf(raw.sorts).flatMap((sort): SalesTableSort[] =>
    isRecord(sort) &&
    typeof sort.key === 'string' &&
    (sort.direction === 'asc' || sort.direction === 'desc')
      ? [{ key: sort.key, direction: sort.direction }]
      : [],
  );
  const filters = arrayOf(raw.filters).flatMap((filter): SalesTableFilter[] =>
    isRecord(filter) &&
    typeof filter.id === 'string' &&
    typeof filter.key === 'string' &&
    typeof filter.operator === 'string' &&
    FILTER_OPERATORS.has(filter.operator)
      ? [
          {
            id: filter.id,
            key: filter.key,
            operator: filter.operator as FilterOperator,
            ...(typeof filter.value === 'string' ? { value: filter.value } : {}),
          },
        ]
      : [],
  );
  const widths = Object.fromEntries(
    Object.entries(isRecord(raw.widths) ? raw.widths : {}).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]),
    ),
  );
  const byKind = parseByKind(raw.byKind);
  return {
    order: strings(raw.order),
    hidden: strings(raw.hidden),
    ...(strings(raw.shown).length > 0 ? { shown: strings(raw.shown) } : {}),
    sorts,
    filters,
    ...(Object.keys(widths).length > 0 ? { widths } : {}),
    ...(Array.isArray(raw.kanbans) ? { kanbans: raw.kanbans as unknown[] } : {}),
    ...(isRecord(raw.defaultKanban) ? { defaultKanban: raw.defaultKanban } : {}),
    ...(isRecord(raw.calendar) ? { calendar: raw.calendar } : {}),
    ...(byKind ? { byKind } : {}),
  };
}

/** 뷰의 `byKind`. 모르는 탭과 모양이 틀린 칸은 버리고, 남는 것이 없으면 `undefined`. */
function parseByKind(raw: unknown): SalesTableView['byKind'] {
  if (!isRecord(raw)) return undefined;
  const entries = (['LEAD', 'CUSTOMER'] as const).flatMap((kind) => {
    const hiding = raw[kind];
    if (!isRecord(hiding)) return [];
    const shown = strings(hiding.shown);
    return [
      [kind, { hidden: strings(hiding.hidden), ...(shown.length > 0 ? { shown } : {}) }] as const,
    ];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** 컬럼·선택지·필터 줄의 새 id. 서버가 아니라 화면이 정한다. 서버는 `c_`·`o_` 뒤 40자까지의 영문·숫자·`_`·`-` 만 받는다. */
export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
