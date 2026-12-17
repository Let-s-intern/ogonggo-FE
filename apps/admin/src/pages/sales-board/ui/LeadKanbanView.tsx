import { useState, type DragEvent } from 'react';
import { Callout, cn } from '@ogonggo/ui';
import type { BoardLead } from '@/entities/sales-board/model/board';
import { sortLeadCards } from '@/entities/sales-deal/model/board';
import { type DealKanban, NO_VALUE, visibleColumns } from '@/entities/sales-deal/model/kanban';
import {
  type LeadKanbanSources,
  allLeadColumns,
  groupLeads,
  leadColumnKey,
  leadMoveChange,
} from '@/entities/sales-deal/model/leadKanban';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { LEAD_DRAG_TYPE, LeadCard } from './KanbanView';
import { useMoveLeadCard } from './useMoveLeadCard';

/** 칸마다 한 번에 그리는 카드 수. `더 보기` 로 이만큼씩 늘린다(기본 칸반의 리드 카드와 같다). */
const LEAD_PAGE = 30;

/**
 * 운영자가 만든 리드 칸반 한 장(카드 종류 `lead`, 2026-12-17 사용자). 카드는 리드·고객사 카드이고 칸은 설정의 기준(영업 단계,
 * 구분, 담당자, 카테고리, 첫 연락 수단, 리드 표 선택 속성)의 값이다(`entities/sales-deal/model/leadKanban.ts`). 보드 필터를 건
 * 카드를 받는다. 칸 순서·숨김은 딜 칸반과 같은 설정이다.
 *
 * 카드를 다른 칸에 끌어 놓으면 그 리드의 기준 값을 바꾼다(`useMoveLeadCard`). `값 없음` 칸에 놓으면 그 값을 비운다. 저장하는
 * 동안 카드는 놓은 칸에 깜빡이며 있고, 실패하면 원래 칸으로 돌아가고 위에 오류가 뜬다. 카드를 누르면 리드 상세가 열린다.
 * 칸 안은 마지막 컨택이 늦은 순이고 30장씩 그린다.
 */
export function LeadKanbanView({
  kanban,
  sources,
  onOpenLead,
}: {
  kanban: DealKanban;
  /** 칸과 카드. `leads` 는 보드 필터를 건 리드·고객사 카드다. */
  sources: LeadKanbanSources;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [moving, setMoving] = useState<Record<number, string>>({});
  const [limits, setLimits] = useState<Record<string, number>>({});
  const { move, error } = useMoveLeadCard();
  const { leads, properties } = sources;
  const columns = allLeadColumns(kanban.groupBy, sources);

  if (!columns) {
    return (
      <Callout tone="info">
        칸을 나누던 속성이 지워졌어요. 칸반 설정에서 기준을 다시 골라 주세요.
      </Callout>
    );
  }
  const shown = visibleColumns(kanban, columns);
  const groups = groupLeads(leads, kanban.groupBy, shown, properties, moving);

  const moveTo = (lead: BoardLead, key: string) => {
    if (leadColumnKey(lead, kanban.groupBy, properties) === key) return;
    const change = leadMoveChange(kanban.groupBy, key);
    if (!change) return;
    setMoving((current) => ({ ...current, [lead.id]: key }));
    void move(lead.id, change).finally(() => setMoving(({ [lead.id]: _done, ...rest }) => rest));
  };
  const drop = (event: DragEvent, key: string) => {
    event.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const lead = leads.find(
      (card) => card.id === Number(event.dataTransfer.getData(LEAD_DRAG_TYPE)),
    );
    if (lead) moveTo(lead, key);
  };

  return (
    <>
      {error ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(error) ?? '옮기지 못했습니다. 원래 칸으로 되돌렸습니다.'}
        </Callout>
      ) : null}
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">
          보이는 칸이 없어요. 칸반 설정에서 칸을 켜 주세요.
        </p>
      ) : null}
      <div className="flex h-[calc(100vh-17rem)] min-h-96 gap-2 overflow-x-auto pb-4">
        {shown.map((column) => {
          const cards = sortLeadCards(groups.get(column.key) ?? []);
          const limit = limits[column.key] ?? LEAD_PAGE;
          const isTarget = dragOver === column.key;
          return (
            <section
              key={column.key}
              aria-label={column.name}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes(LEAD_DRAG_TYPE)) return;
                event.preventDefault();
                setDragOver(column.key);
              }}
              onDragLeave={(event) => {
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                setDragOver((current) => (current === column.key ? null : current));
              }}
              onDrop={(event) => drop(event, column.key)}
              className={cn(
                'flex w-56 shrink-0 flex-col gap-2 rounded-xl p-2 transition-colors',
                isTarget ? 'bg-blue-50 outline-2 outline-blue-300' : 'bg-gray-100',
              )}
            >
              <h2 className="flex items-center gap-1.5 px-0.5 pt-0.5 text-[13px] font-bold text-gray-900">
                <span className={cn('truncate', column.key === NO_VALUE && 'text-gray-500')}>
                  {column.name}
                </span>
                <span className="font-normal text-gray-500">{cards.length}</span>
              </h2>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                {cards.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 px-2 py-6 text-center text-xs text-gray-400">
                    {isTarget ? '여기에 놓기' : '카드를 끌어 놓으면 이 칸으로 옮겨요'}
                  </p>
                ) : (
                  cards.slice(0, limit).map((lead) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      dragging={draggingId === lead.id}
                      saving={lead.id in moving}
                      onDragStart={() => setDraggingId(lead.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOver(null);
                      }}
                      onOpen={() => onOpenLead(lead.id)}
                    />
                  ))
                )}
                {cards.length > limit ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLimits((current) => ({ ...current, [column.key]: limit + LEAD_PAGE }))
                    }
                    className="rounded-md px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-200"
                  >
                    더 보기 ({cards.length - limit}장 남음)
                  </button>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
