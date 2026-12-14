import { useState, type DragEvent } from 'react';
import { Callout, Modal, cn } from '@ogonggo/ui';
import {
  useUpdateSalesDeal,
  useUpdateSalesDealCustomFields,
} from '@/entities/sales-deal/api/useSalesDeals';
import { dealProductName, sortBoardDeals } from '@/entities/sales-deal/model/board';
import {
  type DealKanban,
  type KanbanColumn,
  NO_VALUE,
  STAGE_GROUP,
  allColumns,
  dealColumnKey,
  groupDeals,
  moveChange,
  visibleColumns,
} from '@/entities/sales-deal/model/kanban';
import type {
  CreateSalesDealRequest,
  SalesDeal,
  SalesDealOptions,
} from '@/entities/sales-deal/model/types';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { NewDealForm } from '@/features/sales-deal-create';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { DRAG_TYPE, DealCard } from './KanbanView';

/**
 * 운영자가 만든 칸반 한 장(PRD `prd-sales-deal-contract-split.md` 4장). 칸은 설정의 기준(딜 단계, 딜 담당자, 딜 표 선택
 * 속성)의 값이고 카드는 기본 칸반과 같은 딜 카드다. 보드 필터를 건 딜을 받는다. 리드 카드는 기본 칸반에만 있다.
 *
 * 칸 맨 위 `+ 딜 추가` 는 기본 칸반과 같은 새 딜 폼을 띄우고, 만든 딜이 그 칸에 들어가게 그 칸의 값으로 만든다(2026-12-14
 * 사용자). 단계 기준이면 그 단계로 시작하고, 담당자·속성 기준이면 그 값을 만들기 본문에 함께 보낸다. `값 없음` 칸에서는 비워 둔다.
 *
 * 카드를 다른 칸에 끌어 놓으면 그 딜의 기준 값을 바꾼다(단계·담당자는 딜 `PATCH`, 속성은 사용자 정의 값). `값 없음` 칸에 놓으면
 * 담당자·속성을 비운다. 칸 안은 기본 칸반처럼 만든 순(최근 먼저)이다.
 */
export function CustomKanbanView({
  kanban,
  deals,
  options,
  properties,
  managers,
  onOpen,
}: {
  kanban: DealKanban;
  deals: SalesDeal[];
  options: SalesDealOptions;
  properties: SalesTableProperty[];
  managers: KanbanColumn[];
  onOpen: (deal: SalesDeal) => void;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [adding, setAdding] = useState<KanbanColumn | null>(null);
  const update = useUpdateSalesDeal();
  const updateCustom = useUpdateSalesDealCustomFields();
  const columns = allColumns(kanban.groupBy, { options, properties, managers, deals });

  if (!columns) {
    return (
      <Callout tone="info">
        칸을 나누던 속성이 지워졌어요. 칸반 설정에서 기준을 다시 골라 주세요.
      </Callout>
    );
  }
  const shown = visibleColumns(kanban, columns);
  const groups = groupDeals(deals, kanban.groupBy, shown, properties);

  const moveTo = (deal: SalesDeal, key: string) => {
    if (dealColumnKey(deal, kanban.groupBy, properties) === key) return;
    const change = moveChange(kanban.groupBy, key);
    if (!change) return;
    if (change.kind === 'fields') update.mutate({ id: deal.id, fields: change.fields });
    else updateCustom.mutate({ id: deal.id, values: change.values });
  };
  const drop = (event: DragEvent, key: string) => {
    event.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const deal = deals.find((row) => row.id === Number(event.dataTransfer.getData(DRAG_TYPE)));
    if (deal) moveTo(deal, key);
  };
  const failed = update.error ?? updateCustom.error;
  /** 칸에서 만들 딜이 그 칸에 놓이도록 보낼 값. 끌어 옮길 때 저장하는 값과 같다. */
  const createValues = (key: string): Omit<CreateSalesDealRequest, 'salesLeadId' | 'name'> => {
    const change = key === NO_VALUE ? null : moveChange(kanban.groupBy, key);
    if (!change) return {};
    return change.kind === 'fields' ? change.fields : { customFields: change.values };
  };

  return (
    <>
      {failed ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(failed) ?? '옮기지 못했습니다. 원래 칸으로 되돌렸습니다.'}
        </Callout>
      ) : null}
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">
          보이는 칸이 없어요. 칸반 설정에서 칸을 켜 주세요.
        </p>
      ) : null}
      <div className="flex h-[calc(100vh-17rem)] min-h-96 gap-2 overflow-x-auto pb-4">
        {shown.map((column) => {
          const cards = sortBoardDeals(groups.get(column.key) ?? []);
          const isTarget = dragOver === column.key;
          return (
            <section
              key={column.key}
              aria-label={column.name}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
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
                <span className={cn('truncate', column.key === '' && 'text-gray-500')}>
                  {column.name}
                </span>
                <span className="font-normal text-gray-500">{cards.length}</span>
              </h2>
              <button
                type="button"
                onClick={() => setAdding(column)}
                className="rounded-md px-1.5 py-1 text-left text-xs text-gray-500 hover:bg-gray-200"
              >
                + 딜 추가
              </button>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                {cards.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 px-2 py-6 text-center text-xs text-gray-400">
                    {isTarget ? '여기에 놓기' : '카드를 끌어 놓으면 이 칸으로 옮겨요'}
                  </p>
                ) : (
                  cards.map((deal) => (
                    <DealCard
                      key={deal.id}
                      deal={deal}
                      product={dealProductName(deal, properties)}
                      stages={options.stages}
                      dragging={draggingId === deal.id}
                      saving={
                        (update.isPending && update.variables?.id === deal.id) ||
                        (updateCustom.isPending && updateCustom.variables?.id === deal.id)
                      }
                      onDragStart={() => setDraggingId(deal.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOver(null);
                      }}
                      onOpen={() => onOpen(deal)}
                      onMove={(stageId) => {
                        if (stageId !== deal.stageId) {
                          update.mutate({ id: deal.id, fields: { stageId } });
                        }
                      }}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
      {adding ? (
        <Modal
          open
          title={`새 딜 · ${adding.name}`}
          description="리드·고객사를 먼저 고르세요. 만든 딜은 이 칸에 들어가요. 만들면 칸을 비우고 열어 둬 이어서 더할 수 있어요."
          onClose={() => setAdding(null)}
          className="w-[min(56rem,calc(100vw-var(--assistant-width,0px)-2rem))]"
        >
          <NewDealForm
            stageId={kanban.groupBy === STAGE_GROUP ? adding.key : undefined}
            values={createValues(adding.key)}
            onClose={() => setAdding(null)}
          />
        </Modal>
      ) : null}
    </>
  );
}
