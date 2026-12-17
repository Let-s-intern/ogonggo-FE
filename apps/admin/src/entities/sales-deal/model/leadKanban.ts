import { type AdminSalesLeadKindRequestKind, enumOptions } from '@ogonggo/api/src/admin';
import type { BoardLead } from '@/entities/sales-board/model/board';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { type CellValue, customValue } from '@/entities/sales-table/model/value';
import { type KanbanColumn, MANAGER_GROUP, NO_VALUE, NO_VALUE_LABEL, STAGE_GROUP } from './kanban';

/**
 * 리드 칸반(커스텀 칸반의 카드 종류 `lead`, 2026-12-17 사용자). 카드 하나가 리드·고객사 행 하나(보드 카드)이고 칸은 고른
 * 기준의 값이다. 설정 모양, 칸 순서·숨김(`visibleColumns`), 지운 속성 안내는 딜 칸반과 같다(`kanban.ts`).
 *
 * 칸을 나누는 기준(`groupBy`)은 이렇다.
 * - `stage` 리드 영업 단계(세일즈 옵션 `STAGE`). 딜 단계와 다른 목록이다. 비어 있을 수 없어 `값 없음` 칸이 없다.
 * - `kind` 구분(리드·고객사). 같은 이유로 `값 없음` 칸이 없다.
 * - `manager` 담당자, `category` 카테고리, `source` 첫 연락 수단. 비어 있을 수 있어 값이 없는 카드는 `값 없음` 칸이다.
 * - 리드 표(`GET /api/v1/admin/sales-board/table`)의 선택·다중 선택 속성 id(`c_...`). 값이 없거나 지운 선택지면 `값 없음`
 *   칸이다. 다중 선택이면 카드가 고른 값마다 그 칸에 하나씩 놓인다(운영자가 더한 `컨택 단계` 열, 2026-12-17 사용자). 글자·숫자·
 *   날짜·URL·체크박스는 칸이 정해지지 않아 고르지 않는다.
 *
 * 단계·담당자·카테고리·첫 연락 수단은 목록에 없는 값(지운 옵션, 관리자가 아닌 담당자)의 카드가 있으면 그 값의 칸을 목록 뒤에
 * 붙인다. 딜 담당자 칸처럼 카드가 갑자기 사라지지 않게 한다. React 를 쓰지 않는 순수 함수만 두어 노드에서 바로 돌려 볼 수 있다.
 */

export const KIND_GROUP = 'kind';
export const CATEGORY_GROUP = 'category';
export const SOURCE_GROUP = 'source';

/** 구분 칸. 서버 enum 순서(리드, 고객사)다. */
const KIND_COLUMNS: KanbanColumn[] = enumOptions('SalesLeadKind').map((option) => ({
  key: option.value,
  name: option.label,
}));

/** 칸을 나눌 수 있는 리드 표 속성(선택·다중 선택). */
const isGroupable = (property: SalesTableProperty) =>
  property.type === 'SELECT' || property.type === 'MULTI_SELECT';

/** 리드 칸반의 칸을 나눌 수 있는 기준(리드 고정 칸 다섯과 리드 표의 선택·다중 선택 속성). */
export function leadGroupByOptions(properties: SalesTableProperty[]): KanbanColumn[] {
  return [
    { key: STAGE_GROUP, name: '영업 단계' },
    { key: KIND_GROUP, name: '구분' },
    { key: MANAGER_GROUP, name: '담당자' },
    { key: CATEGORY_GROUP, name: '카테고리' },
    { key: SOURCE_GROUP, name: '첫 연락 수단' },
    ...properties
      .filter(isGroupable)
      .map((property) => ({ key: property.id, name: property.name })),
  ];
}

export interface LeadKanbanSources {
  /** 리드 영업 단계(세일즈 옵션 `STAGE`), 선택지 순서. 키는 옵션 id 글자다. */
  stages: KanbanColumn[];
  /** 카테고리(세일즈 옵션 `CATEGORY`). */
  categories: KanbanColumn[];
  /** 첫 연락 수단(세일즈 옵션 `SOURCE`). */
  sources: KanbanColumn[];
  /** 관리자 회원(`{ key: userId, name }`). */
  managers: KanbanColumn[];
  /** 리드 표의 속성. */
  properties: SalesTableProperty[];
  leads: BoardLead[];
}

/** 고정 칸 기준이면 그 칸의 목록, 아니면 `undefined`. */
function listedColumns(groupBy: string, sources: LeadKanbanSources): KanbanColumn[] | undefined {
  switch (groupBy) {
    case STAGE_GROUP:
      return sources.stages;
    case KIND_GROUP:
      return KIND_COLUMNS;
    case MANAGER_GROUP:
      return sources.managers;
    case CATEGORY_GROUP:
      return sources.categories;
    case SOURCE_GROUP:
      return sources.sources;
    default:
      return undefined;
  }
}

/** 고정 칸 기준이면 카드의 값(`null` 은 값 없음), 리드 표 속성 기준이면 `undefined`. */
function fixedValue(lead: BoardLead, groupBy: string): KanbanColumn | null | undefined {
  switch (groupBy) {
    case STAGE_GROUP:
      return { key: String(lead.stage.id), name: lead.stage.name };
    case KIND_GROUP:
      return {
        key: lead.kind,
        name: KIND_COLUMNS.find((column) => column.key === lead.kind)?.name ?? lead.kind,
      };
    case MANAGER_GROUP:
      return lead.manager
        ? {
            key: String(lead.manager.userId),
            name: lead.manager.name ?? `회원 ${lead.manager.userId}`,
          }
        : null;
    case CATEGORY_GROUP:
      return lead.category ? { key: String(lead.category.id), name: lead.category.name } : null;
    case SOURCE_GROUP:
      return lead.source ? { key: String(lead.source.id), name: lead.source.name } : null;
    default:
      return undefined;
  }
}

/**
 * 기준의 모든 칸(순서·숨김을 걸기 전, 기본 순서). 기준이 된 리드 표 속성이 지워졌거나 선택·다중 선택 속성이 아니면 `null`
 * 이다.
 */
export function allLeadColumns(groupBy: string, sources: LeadKanbanSources): KanbanColumn[] | null {
  const listed = listedColumns(groupBy, sources);
  if (listed) {
    const columns = [...listed];
    for (const lead of sources.leads) {
      const value = fixedValue(lead, groupBy);
      if (value && !columns.some((column) => column.key === value.key)) columns.push(value);
    }
    return groupBy === STAGE_GROUP || groupBy === KIND_GROUP
      ? columns
      : [...columns, { key: NO_VALUE, name: NO_VALUE_LABEL }];
  }
  const property = sources.properties.find((item) => item.id === groupBy);
  if (!property || !isGroupable(property)) return null;
  return [
    ...property.options.map((option) => ({ key: option.id, name: option.name })),
    { key: NO_VALUE, name: NO_VALUE_LABEL },
  ];
}

/**
 * 리드 카드가 놓일 칸의 키들. 다중 선택 속성이면 고른 값마다 하나씩이고, 그 밖에는 하나다. 값이 없거나 지운 선택지면
 * `[값 없음]` 이다.
 */
export function leadColumnKeys(
  lead: BoardLead,
  groupBy: string,
  properties: SalesTableProperty[],
): string[] {
  const fixed = fixedValue(lead, groupBy);
  if (fixed !== undefined) return [fixed?.key ?? NO_VALUE];
  const property = properties.find((item) => item.id === groupBy);
  if (!property) return [NO_VALUE];
  const value = customValue(property, lead.customFields[groupBy]);
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? value : [NO_VALUE];
}

/**
 * 칸 키마다 리드 카드. 칸이 없는 키의 카드는 `값 없음` 칸이 있으면 거기, 없으면 빠진다(숨긴 칸). 다중 선택이면 한 카드가
 * 여러 칸에 놓인다(`값 없음` 에는 한 번만). `moving` 은 저장 중인 카드의 놓은 칸 키(카드 id 마다)이고, 저장이 끝나 카드를 다시
 * 읽을 때까지 그 칸에만 둔다.
 */
export function groupLeads(
  leads: BoardLead[],
  groupBy: string,
  columns: KanbanColumn[],
  properties: SalesTableProperty[],
  moving: Record<number, string> = {},
): Map<string, BoardLead[]> {
  const groups = new Map(columns.map((column) => [column.key, [] as BoardLead[]]));
  for (const lead of leads) {
    const movingKey = moving[lead.id];
    const keys = movingKey === undefined ? leadColumnKeys(lead, groupBy, properties) : [movingKey];
    const targets = new Set(keys.map((key) => (groups.has(key) ? key : NO_VALUE)));
    for (const key of targets) groups.get(key)?.push(lead);
  }
  return groups;
}

/** 리드 수정(PUT)으로 바꾸는 칸. 이름은 리드 폼 값(`SalesLeadFormValues`)의 칸 이름이다. */
export type LeadReplaceField = 'managerUserId' | 'categoryOptionId' | 'sourceOptionId';

/**
 * 리드 카드를 칸에 놓았을 때 저장할 값.
 * - `stage` 단계 바꾸기(`PATCH /sales-leads/{id}/stage`), `leadKind` 구분 바꾸기(`PATCH .../kind`)
 * - `replace` 담당자·카테고리·첫 연락 수단. 단일 칸 PATCH 가 없어 상세를 읽어 통째로 바꾼다(PUT). 값은 폼 값처럼 id 글자이고
 *   빈 글자는 비운다.
 * - `custom` 리드 표 속성(`PATCH .../custom-fields`). `null` 은 비운다. 칸반의 선택 속성은 선택지 id 하나를 넣고, 리드 표의
 *   여러 행 바꾸기는 속성 타입의 값(다중 선택이면 선택지 id 목록)을 넣는다. 칸반의 다중 선택 속성은 옮긴 뒤의 선택지 id 목록을
 *   넣는다.
 */
export type LeadMoveChange =
  | { kind: 'stage'; stageOptionId: number }
  | { kind: 'leadKind'; value: AdminSalesLeadKindRequestKind }
  | { kind: 'replace'; field: LeadReplaceField; value: string }
  | { kind: 'custom'; values: Record<string, CellValue> };

const REPLACE_FIELDS: Record<string, LeadReplaceField> = {
  [MANAGER_GROUP]: 'managerUserId',
  [CATEGORY_GROUP]: 'categoryOptionId',
  [SOURCE_GROUP]: 'sourceOptionId',
};

/**
 * 카드를 `from` 칸에서 `key` 칸에 놓았을 때 바꿀 값. `값 없음` 칸이면 담당자·카테고리·첫 연락 수단·속성을 비운다. 단계·구분은
 * 비울 수 없어 `null` 을 준다(옮기지 않음). 모르는 구분 값도 `null` 이다.
 *
 * 다중 선택 속성이면 지금 고른 값(`current`)에서 `from` 값을 빼고 `key` 값을 더한다. 다른 값은 그대로다. `값 없음` 칸에서
 * 끌어 오면 더하기만, `값 없음` 칸에 놓으면 빼기만 한다. 남는 값이 없으면 비운다.
 */
export function leadMoveChange(
  groupBy: string,
  key: string,
  multi?: { from: string; current: string[] },
): LeadMoveChange | null {
  if (groupBy === STAGE_GROUP) {
    return key === NO_VALUE ? null : { kind: 'stage', stageOptionId: Number(key) };
  }
  if (groupBy === KIND_GROUP) {
    return key === 'LEAD' || key === 'CUSTOMER' ? { kind: 'leadKind', value: key } : null;
  }
  const field = REPLACE_FIELDS[groupBy];
  if (field) return { kind: 'replace', field, value: key };
  if (multi) {
    const next = multi.current.filter((value) => value !== multi.from && value !== NO_VALUE);
    if (key !== NO_VALUE && !next.includes(key)) next.push(key);
    return { kind: 'custom', values: { [groupBy]: next.length > 0 ? next : null } };
  }
  return { kind: 'custom', values: { [groupBy]: key === NO_VALUE ? null : key } };
}
