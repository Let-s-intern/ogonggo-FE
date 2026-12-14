import { useState } from 'react';
import { Button, Callout, cn } from '@ogonggo/ui';
import { useSalesDealTableEditor } from '@/entities/sales-deal/api/useSalesDeals';
import type { BoardLeadCard } from '@/entities/sales-deal/model/board';
import {
  type DealKanban,
  type KanbanColumn,
  STAGE_GROUP,
  allColumns,
  defaultKanbanName,
  parseDefaultKanban,
  parseKanbans,
} from '@/entities/sales-deal/model/kanban';
import type { SalesDeal, SalesDealOptions } from '@/entities/sales-deal/model/types';
import { newId } from '@/entities/sales-table/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { CustomKanbanView } from './CustomKanbanView';
import { KanbanSettingsModal } from './KanbanSettingsModal';
import { KanbanView } from './KanbanView';

/**
 * 칸반 보기의 탭(PRD `prd-sales-deal-contract-split.md` 4장). 첫 탭은 기본 칸반(딜 단계, 리드 카드 포함)이고 지울 수 없다. 그
 * 뒤로 운영자가 만든 칸반이 저장한 순서대로 놓이고, 끝에 `+ 칸반 추가` 가 있다. 고른 탭은 주소(`?kanban=<id>`)에 남는다.
 * 기본 칸반도 설정 창에서 이름·칸 순서·숨김을 바꾼다(`view.defaultKanban`, 2026-12-14 사용자).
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
  leads: BoardLeadCard[];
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

  const saveKanbans = (next: DealKanban[]) => {
    setError(null);
    editor.saveView({ ...view, kanbans: next });
  };
  const saveBase = (next: Pick<DealKanban, 'name' | 'order' | 'hidden'>) => {
    setError(null);
    editor.saveView({ ...view, defaultKanban: { ...next } });
  };
  const columnsOf = (groupBy: string) =>
    allColumns(groupBy, { options, properties, managers, deals });

  const tab = (id: string, label: string) => (
    <button
      key={id || 'default'}
      type="button"
      role="tab"
      aria-selected={(active?.id ?? '') === id}
      onClick={() => onKanbanChange(id)}
      className={cn(
        'h-8 max-w-48 shrink-0 truncate rounded-md px-3 text-[13px] transition-colors',
        (active?.id ?? '') === id
          ? 'bg-blue-50 font-bold text-blue-700'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
      )}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <div
          role="tablist"
          aria-label="칸반"
          className="flex min-w-0 items-center gap-1 overflow-x-auto"
        >
          {tab('', defaultKanbanName(base))}
          {kanbans.map((kanban) => tab(kanban.id, kanban.name))}
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="h-8 shrink-0 rounded-md px-3 text-[13px] text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          >
            + 칸반 추가
          </button>
        </div>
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

      {active ? (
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
          kanban={{ ...base, id: '', name: defaultKanbanName(base), groupBy: STAGE_GROUP }}
          position={0}
          count={kanbans.length}
          properties={properties}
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
