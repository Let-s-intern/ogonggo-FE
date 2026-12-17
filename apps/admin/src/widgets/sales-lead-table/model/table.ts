import type {
  PropertyOption,
  PropertyType,
  SalesTableKind,
  SalesTableProperty,
  SalesTableView,
} from '@/entities/sales-table/model/types';
import {
  type TableColumn,
  applyView as applyTableView,
  customColumns as tableCustomColumns,
  orderColumns as orderTableColumns,
} from '@/entities/sales-table/model/table';
import { type BoardLead, sortByNextAction } from '@/entities/sales-board/model/board';

/**
 * 목록 표(노션식)의 리드 컬럼. 필터·정렬·순서 규칙은 딜 표와 함께 쓰는 `entities/sales-table/model/table` 에 있고, 여기는
 * 리드 행의 기본 컬럼과 표의 기본 순서(다음 액션일이 가까운 순)만 정한다.
 *
 * 기본 컬럼 중 메모·계약에서 계산되는 칸(최근 상황, 다음 예정, 컨택 기록 등)은 노션의 롤업처럼 읽기만 한다.
 *
 * 구분(리드·고객사)도 기본 컬럼에 두지 않는다. 회원·리드·고객사 페이지의 탭이 구분을 정한다(2026-12-09 사용자).
 *
 * 첫 연락 수단은 기본 컬럼에 두지 않는다(2026-12-08 사용자 요청으로 세일즈 화면에서 숨김). 값은 서버에 그대로 남아 있다.
 *
 * 단계는 리드 영업 단계(세일즈 옵션 `STAGE`)다. 세일즈 보드 리드 칸반이 다시 쓰고, 여러 행을 한꺼번에 바꾼 뒤 목록에서 확인할
 * 수 있게 선택 칸으로 둔다(2026-12-17 사용자). 비울 수 없다.
 */

export interface LeadColumn extends TableColumn<BoardLead> {
  /** 칸에서 바로 고치지 않고 눌러서 타임라인 모달로 고치는 칸(최근 상황·다음 예정). */
  opensNotes?: boolean;
}

/** 늘 맨 앞에 고정되고 숨길 수 없는 컬럼(노션의 제목 칸). */
export const TITLE_KEY = 'companyName';

const text = (value: string | null | undefined) => (value ? value : null);

/** 기본 컬럼. 선택 칸의 선택지는 서버 옵션이라 화면이 넘긴다. */
export function builtInColumns(choices: {
  stages: PropertyOption[];
  categories: PropertyOption[];
  managers: PropertyOption[];
}): LeadColumn[] {
  const column = (
    key: string,
    name: string,
    type: PropertyType,
    editable: boolean,
    value: LeadColumn['value'],
    options?: PropertyOption[],
  ): LeadColumn => ({ key, name, type, builtIn: true, editable, value, options });
  return [
    column(TITLE_KEY, '회사명', 'TEXT', true, (row) => row.companyName),
    column('name', '이름', 'TEXT', true, (row) => text(row.name)),
    column('title', '직함', 'TEXT', true, (row) => text(row.title)),
    column('stage', '단계', 'SELECT', true, (row) => String(row.stage.id), choices.stages),
    column(
      'category',
      '카테고리',
      'SELECT',
      true,
      (row) => (row.category ? String(row.category.id) : null),
      choices.categories,
    ),
    column(
      'manager',
      '담당자',
      'SELECT',
      true,
      (row) => (row.manager ? String(row.manager.userId) : null),
      choices.managers,
    ),
    // 타임라인 메모에서 계산되는 칸이지만 누르면 타임라인 모달이 떠서 고칠 수 있다(2026-12-08 사용자).
    {
      ...column('latestNote', '최근 상황', 'TEXT', true, (row) => text(row.latestNote?.content)),
      opensNotes: true,
      width: 240,
    },
    {
      ...column('scheduledNote', '다음 예정', 'DATE', true, (row) => text(row.scheduledNote?.date)),
      opensNotes: true,
      width: 240,
    },
    column('recordCount', '컨택 기록', 'NUMBER', false, (row) => row.recordCount),
    column('lastContactedDate', '마지막 컨택', 'DATE', false, (row) => text(row.lastContactedDate)),
    {
      ...column('contract', '대표 계약', 'TEXT', false, (row) => text(row.contract?.contractName)),
      width: 240,
    },
    column('memberLinked', '오공고 가입', 'CHECKBOX', false, (row) => row.memberLinked),
    column('registeredAt', '등록일', 'DATE', false, (row) => row.registeredAt.slice(0, 10)),
  ];
}

export const customColumns = (properties: SalesTableProperty[]) =>
  tableCustomColumns<BoardLead>(properties, (row) => row.customFields);

export const orderColumns = <Column extends { key: string }>(
  columns: Column[],
  view: SalesTableView,
) => orderTableColumns(columns, view, TITLE_KEY);

/** 필터를 모두 건 뒤 정렬한다. 정렬이 없으면 다음 액션일이 가까운 순(보드의 기본)이다. */
export const applyView = (rows: BoardLead[], columns: LeadColumn[], view: SalesTableView) =>
  applyTableView(rows, columns, view, sortByNextAction);

/** 탭(구분)에서 보는 뷰. 그 탭이 숨김을 따로 저장했으면 그것을, 아니면 공용 숨김(`hidden`·`shown`)을 쓴다. */
export function viewOfKind(view: SalesTableView, kind: SalesTableKind): SalesTableView {
  const own = view.byKind?.[kind];
  if (!own) return view;
  const { shown: _common, ...rest } = view;
  return { ...rest, hidden: own.hidden, ...(own.shown ? { shown: own.shown } : {}) };
}

const sameKeys = (a: string[] = [], b: string[] = []) =>
  a.length === b.length && a.every((key, index) => key === b[index]);

/**
 * 탭에서 고친 뷰(`next`)를 저장할 문서 뷰로. 숨김·켬이 바뀌었으면 그 탭 것(`byKind`)에만 적고 공용 숨김과 다른 탭은 그대로
 * 둔다. 순서·폭·정렬·필터는 공용이라 `next` 의 것을 그대로 쓴다.
 */
export function withKindView(
  base: SalesTableView,
  kind: SalesTableKind,
  next: SalesTableView,
): SalesTableView {
  const current = viewOfKind(base, kind);
  const { shown: _next, ...rest } = next;
  const common = { ...rest, hidden: base.hidden, ...(base.shown ? { shown: base.shown } : {}) };
  if (sameKeys(current.hidden, next.hidden) && sameKeys(current.shown, next.shown)) {
    return { ...common, ...(base.byKind ? { byKind: base.byKind } : {}) };
  }
  return {
    ...common,
    byKind: {
      ...base.byKind,
      [kind]: { hidden: next.hidden, ...(next.shown ? { shown: next.shown } : {}) },
    },
  };
}
