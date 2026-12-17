import { useState } from 'react';
import { Button, Callout, cn } from '@ogonggo/ui';
import type { BoardLead } from '@/entities/sales-board/model/board';
import { useSalesDealTableEditor } from '@/entities/sales-deal/api/useSalesDeals';
import {
  type DealKanban,
  type KanbanColumn,
  type KanbanTarget,
  STAGE_GROUP,
  allColumns,
  defaultKanbanName,
  parseDefaultKanban,
  parseKanbans,
} from '@/entities/sales-deal/model/kanban';
import { type LeadKanbanSources, allLeadColumns } from '@/entities/sales-deal/model/leadKanban';
import type { SalesDeal, SalesDealOptions } from '@/entities/sales-deal/model/types';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import type { SalesOption } from '@/entities/sales-option/model/options';
import { useSalesTable } from '@/entities/sales-table/api/useSalesTable';
import { newId } from '@/entities/sales-table/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { CustomKanbanView } from './CustomKanbanView';
import { KanbanSettingsModal } from './KanbanSettingsModal';
import { KanbanView } from './KanbanView';
import { LeadKanbanView } from './LeadKanbanView';

const optionColumns = (options: SalesOption[] | undefined): KanbanColumn[] =>
  (options ?? []).map((option) => ({ key: String(option.id), name: option.name }));

/**
 * 칸반 보기의 탭(PRD `prd-sales-deal-contract-split.md` 4장). 첫 탭은 기본 칸반(딜 단계, 리드 카드 포함)이고 지울 수 없다. 그
 * 뒤로 운영자가 만든 칸반이 저장한 순서대로 놓이고, 끝에 `+ 칸반 추가` 가 있다. 고른 탭은 주소(`?kanban=<id>`)에 남는다.
 * 기본 칸반도 설정 창에서 이름·칸 순서·숨김을 바꾼다(`view.defaultKanban`, 2026-12-14 사용자). 운영자가 만든 칸반은 카드
 * 종류가 딜이면 `CustomKanbanView`, 리드·고객사면 `LeadKanbanView` 로 그린다(2026-12-17 사용자).
 *
 * 칸반 목록은 딜 표 문서의 뷰(`view.kanbans`)다. 저장은 표 문서 통째 교체라 지금 속성과 표 뷰를 함께 보내고, 실패하면
 * 되돌린다(`useSalesDealTableEditor`).
 */
export function KanbanBoard({
  deals,
  leads,
  options,
  managers,
  today,
  kanbanId,
  onKanbanChange,
  onOpen,
  onOpenLead,
}: {
  deals: SalesDeal[];
  /** 리드·고객사 카드. 보드 필터를 건 뒤다. 기본 칸반의 `시작 전` 칸과 리드 칸반이 쓴다. */
  leads: BoardLead[];
  options: SalesDealOptions;
  managers: KanbanColumn[];
  today: string;
  /** 고른 커스텀 칸반 id. 빈 값이면 기본 칸반이다. */
  kanbanId: string;
  onKanbanChange: (id: string) => void;
  onOpen: (deal: SalesDeal) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const editor = useSalesDealTableEditor(setError);
  const { properties, view } = editor.table;
  const kanbans = parseKanbans(view.kanbans);
  const active = kanbans.find((kanban) => kanban.id === kanbanId);
  const base = parseDefaultKanban(view.defaultKanban);
  const [editing, setEditing] = useState<'new' | 'default' | DealKanban | null>(null);
  // 리드 칸반의 칸. 단계·카테고리·첫 연락 수단은 리드의 세일즈 옵션이고(딜 단계와 다르다), 속성은 리드 표의 것이다.
  const { data: leadStages } = useSalesOptions('STAGE');
  const { data: categories } = useSalesOptions('CATEGORY');
  const { data: leadSources } = useSalesOptions('SOURCE');
  const { data: leadTable } = useSalesTable();
  const lead: LeadKanbanSources = {
    stages: optionColumns(leadStages),
    categories: optionColumns(categories),
    sources: optionColumns(leadSources),
    managers,
    properties: leadTable?.properties ?? [],
    leads,
  };

  const saveKanbans = (next: DealKanban[]) => {
    setError(null);
    editor.saveView({ ...view, kanbans: next });
  };
  const saveBase = (next: Pick<DealKanban, 'name' | 'order' | 'hidden'>) => {
    setError(null);
    editor.saveView({ ...view, defaultKanban: { ...next } });
  };
  const columnsOf = (target: KanbanTarget, groupBy: string) =>
    target === 'lead'
      ? allLeadColumns(groupBy, lead)
      : allColumns(groupBy, { options, properties, managers, deals });

  const tab = (id: string, label: string) => (
    <button
      key={id || 'default'}
      type="button"
      role="tab"
      aria-selected={(active?.id ?? '') === id}
      onClick={() => onKanbanChange(id)}
      className={cn(
        'h-11 max-w-48 shrink-0 truncate rounded-t-md border-b-2 px-3 text-base transition-colors',
        (active?.id ?? '') === id
          ? 'border-blue-500 font-semibold text-blue-500'
          : 'border-transparent font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-900',
      )}
    >
      {label}
    </button>
  );

  return (
    <>
      {/* 탭 줄은 `@ogonggo/ui` 의 `Tabs` 모양(고른 탭 파란 밑줄)이고 아래 구분선으로 판과 나눈다. 위의 보기 고르기(알약 모양)와
          헷갈리지 않게 했다(2026-12-14 사용자). `+ 칸반 추가` 는 탭이 아니라 점선 보조 버튼이고, 설정은 고른 탭의 것이라 하나만 오른쪽
          끝에 둔다(탭이 많아 옆으로 넘겨도 겹치지 않는다). */}
      <div className="mb-3 flex items-center gap-3 border-b border-gray-200">
        <div
          role="tablist"
          aria-label="칸반"
          className="-mb-px flex min-w-0 items-end gap-1 overflow-x-auto"
        >
          {tab('', defaultKanbanName(base))}
          {kanbans.map((kanban) => tab(kanban.id, kanban.name))}
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="shrink-0 border-dashed font-medium text-gray-700"
          onClick={() => setEditing('new')}
        >
          + 칸반 추가
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="ml-auto shrink-0"
          onClick={() => setEditing(active ?? 'default')}
        >
          칸반 설정
        </Button>
      </div>
      {error ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(error) ?? '칸반 설정을 저장하지 못했습니다. 원래대로 되돌렸습니다.'}
        </Callout>
      ) : null}

      {active?.target === 'lead' ? (
        <LeadKanbanView kanban={active} sources={lead} today={today} onOpenLead={onOpenLead} />
      ) : active ? (
        <CustomKanbanView
          kanban={active}
          deals={deals}
          options={options}
          properties={properties}
          managers={managers}
          onOpen={onOpen}
        />
      ) : (
        <KanbanView
          deals={deals}
          leads={leads}
          options={options}
          settings={base}
          today={today}
          onOpen={onOpen}
          onOpenLead={onOpenLead}
        />
      )}

      {editing === 'default' ? (
        <KanbanSettingsModal
          kanban={{
            ...base,
            id: '',
            name: defaultKanbanName(base),
            target: 'deal',
            groupBy: STAGE_GROUP,
          }}
          position={0}
          count={kanbans.length}
          properties={properties}
          leadProperties={lead.properties}
          columnsOf={columnsOf}
          base={{ leadStageId: options.stages[0]?.id }}
          onClose={() => setEditing(null)}
          onSave={({ name, order, hidden }) => {
            saveBase({ name, order, hidden });
            setEditing(null);
          }}
        />
      ) : editing ? (
        <KanbanSettingsModal
          kanban={editing === 'new' ? undefined : editing}
          position={
            editing === 'new'
              ? kanbans.length
              : kanbans.findIndex((kanban) => kanban.id === editing.id)
          }
          count={kanbans.length}
          properties={properties}
          leadProperties={lead.properties}
          columnsOf={columnsOf}
          onClose={() => setEditing(null)}
          onSave={(fields, position) => {
            if (editing === 'new') {
              const created = { id: newId('k'), ...fields };
              saveKanbans([...kanbans, created]);
              onKanbanChange(created.id);
            } else {
              const rest = kanbans.filter((kanban) => kanban.id !== editing.id);
              rest.splice(position, 0, { ...editing, ...fields });
              saveKanbans(rest);
            }
            setEditing(null);
          }}
          onDelete={
            editing === 'new'
              ? undefined
              : () => {
                  saveKanbans(kanbans.filter((kanban) => kanban.id !== editing.id));
                  onKanbanChange('');
                  setEditing(null);
                }
          }
        />
      ) : null}
    </>
  );
}
