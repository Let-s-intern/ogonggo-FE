import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { customValue } from '@/entities/sales-table/model/value';
import type { SalesDeal, SalesDealOptions, SalesDealStageOption } from './types';

/**
 * 커스텀 칸반(PRD `prd-sales-deal-contract-split.md` 4장). 세일즈 보드 칸반 위 탭으로, 기본 칸반(딜 단계, 리드 카드 포함) 뒤에
 * 운영자가 만든 칸반이 놓인다. 칸은 고른 기준의 값이다. 카드 종류(`target`)는 딜 또는 리드·고객사다(2026-12-17 사용자).
 * 종류가 없는 예전 칸반은 딜 칸반으로 읽는다. 아래 기준과 칸 계산은 딜 칸반의 것이고, 리드 칸반은 `leadKanban.ts` 가 정한다.
 *
 * 설정은 딜 표 문서의 뷰(`view.kanbans`, 서버 `sales_deal_table.view_settings`)에 팀 공용으로 둔다. 서버는 뷰 모양을 보지
 * 않아 스키마를 바꾸지 않는다. 문서 통째 교체라 마지막 저장이 이긴다. 배열 순서가 탭 순서다.
 *
 * 칸을 나누는 기준(`groupBy`)은 셋이다.
 * - `stage` 딜 단계. 선택지 순서대로 칸이 놓이고 단계는 비어 있을 수 없어 `값 없음` 칸이 없다.
 * - `manager` 딜 담당자. 관리자 회원과 딜에 붙은 담당자가 칸이고 담당자가 없는 딜은 `값 없음` 칸이다.
 * - 딜 표 선택 속성의 id(`c_...`). 선택지 순서대로 칸이 놓이고 값이 없거나 지운 선택지인 딜은 `값 없음` 칸이다. 다중 선택은
 *   카드 하나가 한 칸에만 놓일 수 없어 고르지 않는다.
 *
 * 칸 순서(`order`)에 없는 칸은 기본 순서대로 뒤에 붙고(새 단계·선택지가 갑자기 사라지지 않게), 숨긴 칸(`hidden`)은 그리지
 * 않는다. 숨긴 칸의 딜은 보드에 보이지 않는다.
 */
export interface DealKanban {
  id: string;
  name: string;
  target: KanbanTarget;
  groupBy: string;
  order: string[];
  hidden: string[];
}

/** 커스텀 칸반의 카드 종류. `deal` 은 딜 카드, `lead` 는 리드·고객사 카드다. */
export type KanbanTarget = 'deal' | 'lead';

export const STAGE_GROUP = 'stage';
export const MANAGER_GROUP = 'manager';
/** `값 없음` 칸의 키. */
export const NO_VALUE = '';
export const NO_VALUE_LABEL = '값 없음';

export interface KanbanColumn {
  key: string;
  name: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** 표 문서의 `view.kanbans` 를 읽는다. 모양이 틀린 항목은 버린다. 카드 종류가 `lead` 가 아니면 딜 칸반이다. */
export function parseKanbans(raw: unknown): DealKanban[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): DealKanban[] =>
    isRecord(item) &&
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.groupBy === 'string'
      ? [
          {
            id: item.id,
            name: item.name,
            target: item.target === 'lead' ? 'lead' : 'deal',
            groupBy: item.groupBy,
            order: strings(item.order),
            hidden: strings(item.hidden),
          },
        ]
      : [],
  );
}

/** 칸을 나눌 수 있는 기준(딜 단계, 딜 담당자, 딜 표의 선택 속성). */
export function groupByOptions(properties: SalesTableProperty[]): KanbanColumn[] {
  return [
    { key: STAGE_GROUP, name: '딜 단계' },
    { key: MANAGER_GROUP, name: '딜 담당자' },
    ...properties
      .filter((property) => property.type === 'SELECT')
      .map((property) => ({ key: property.id, name: property.name })),
  ];
}

export interface KanbanSources {
  options: SalesDealOptions;
  properties: SalesTableProperty[];
  /** 관리자 회원(`{ id: userId, name }`). */
  managers: KanbanColumn[];
  deals: SalesDeal[];
}

/**
 * 기준의 모든 칸(순서·숨김을 걸기 전, 기본 순서). 기준이 된 속성이 지워졌거나 선택 속성이 아니면 `null` 이다.
 */
export function allColumns(groupBy: string, sources: KanbanSources): KanbanColumn[] | null {
  if (groupBy === STAGE_GROUP) {
    return sources.options.stages.map((stage) => ({ key: stage.id, name: stage.name }));
  }
  if (groupBy === MANAGER_GROUP) {
    const columns = [...sources.managers];
    for (const deal of sources.deals) {
      const key = deal.manager ? String(deal.manager.userId) : null;
      if (key && !columns.some((column) => column.key === key)) {
        columns.push({ key, name: deal.manager?.name ?? `회원 ${key}` });
      }
    }
    return [...columns, { key: NO_VALUE, name: NO_VALUE_LABEL }];
  }
  const property = sources.properties.find((item) => item.id === groupBy);
  if (!property || property.type !== 'SELECT') return null;
  return [
    ...property.options.map((option) => ({ key: option.id, name: option.name })),
    { key: NO_VALUE, name: NO_VALUE_LABEL },
  ];
}

/** 순서(`order`)를 먼저, 나머지는 기본 순서로 붙인 칸. 숨김은 걸지 않는다(설정 창이 쓴다). */
export function orderedColumns(columns: KanbanColumn[], order: string[]): KanbanColumn[] {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const first = order.flatMap((key) => byKey.get(key) ?? []);
  const listed = new Set(first.map((column) => column.key));
  return [...first, ...columns.filter((column) => !listed.has(column.key))];
}

/** 보드에 그릴 칸(순서를 걸고 숨긴 칸을 뺀 것). 커스텀 칸반과 기본 칸반이 같이 쓴다. */
export const visibleColumns = (
  kanban: Pick<DealKanban, 'order' | 'hidden'>,
  columns: KanbanColumn[],
) => orderedColumns(columns, kanban.order).filter((column) => !kanban.hidden.includes(column.key));

/**
 * 기본 칸반(첫 탭, 딜 단계, 리드 카드 포함)의 설정. 딜 표 문서의 `view.defaultKanban` 에 팀 공용으로 둔다. 이름이 비면
 * `기본 칸반` 이다. 칸은 딜 단계 id 이고 기준은 딜 단계로 고정이다. 칸 순서는 칸반에만 걸리고 딜 단계 선택지 순서(다른 화면이
 * 쓰는 값)는 바꾸지 않는다. 숨긴 칸의 딜과 리드 카드(첫 단계 칸)는 칸반에 보이지 않을 뿐이다.
 */
export interface DefaultKanbanSettings {
  name: string;
  order: string[];
  hidden: string[];
}

export const DEFAULT_KANBAN_NAME = '기본 칸반';

/** 표 문서의 `view.defaultKanban` 을 읽는다. 없거나 모양이 틀린 칸은 기본값(이름 없음, 단계 순서 그대로, 숨김 없음)이다. */
export function parseDefaultKanban(raw: unknown): DefaultKanbanSettings {
  if (!isRecord(raw)) return { name: '', order: [], hidden: [] };
  return {
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    order: strings(raw.order),
    hidden: strings(raw.hidden),
  };
}

export const defaultKanbanName = (settings: DefaultKanbanSettings) =>
  settings.name || DEFAULT_KANBAN_NAME;

/** 기본 칸반에 그릴 단계. 설정에 없는 새 단계는 선택지 순서대로 뒤에 붙고, 지운 단계 id 는 무시한다. */
export function visibleStages(
  stages: SalesDealStageOption[],
  settings: DefaultKanbanSettings,
): SalesDealStageOption[] {
  const byId = new Map(stages.map((stage) => [stage.id, stage]));
  return visibleColumns(
    settings,
    stages.map((stage) => ({ key: stage.id, name: stage.name })),
  ).flatMap((column) => byId.get(column.key) ?? []);
}

/** 딜이 놓일 칸의 키. 없는 칸이면 `값 없음` 이다(단계 기준이면 칸이 없는 단계도 그 단계 키 그대로). */
export function dealColumnKey(
  deal: SalesDeal,
  groupBy: string,
  properties: SalesTableProperty[],
): string {
  if (groupBy === STAGE_GROUP) return deal.stageId;
  if (groupBy === MANAGER_GROUP) return deal.manager ? String(deal.manager.userId) : NO_VALUE;
  const property = properties.find((item) => item.id === groupBy);
  if (!property) return NO_VALUE;
  const value = customValue(property, deal.customFields[groupBy]);
  return typeof value === 'string' ? value : NO_VALUE;
}

/** 칸 키마다 딜. 칸이 없는 키의 딜은 `값 없음` 칸이 있으면 거기, 없으면 빠진다. */
export function groupDeals(
  deals: SalesDeal[],
  groupBy: string,
  columns: KanbanColumn[],
  properties: SalesTableProperty[],
): Map<string, SalesDeal[]> {
  const groups = new Map(columns.map((column) => [column.key, [] as SalesDeal[]]));
  for (const deal of deals) {
    const key = dealColumnKey(deal, groupBy, properties);
    (groups.get(key) ?? groups.get(NO_VALUE))?.push(deal);
  }
  return groups;
}

/**
 * 카드를 `key` 칸에 놓았을 때 저장할 값. 단계·담당자는 딜 고정 칸(`PATCH`), 속성은 사용자 정의 값이다. `값 없음` 에 놓으면
 * 담당자·속성을 비운다. 단계는 비울 수 없어 `null` 을 준다(옮기지 않음).
 */
export function moveChange(
  groupBy: string,
  key: string,
):
  | { kind: 'fields'; fields: { stageId: string } | { managerUserId: number | null } }
  | { kind: 'custom'; values: Record<string, string | null> }
  | null {
  if (groupBy === STAGE_GROUP) {
    return key === NO_VALUE ? null : { kind: 'fields', fields: { stageId: key } };
  }
  if (groupBy === MANAGER_GROUP) {
    return { kind: 'fields', fields: { managerUserId: key === NO_VALUE ? null : Number(key) } };
  }
  return { kind: 'custom', values: { [groupBy]: key === NO_VALUE ? null : key } };
}
