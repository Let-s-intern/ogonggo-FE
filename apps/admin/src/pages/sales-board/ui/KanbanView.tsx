import { useState, type DragEvent } from 'react';
import { Callout, Select, cn } from '@ogonggo/ui';
import type {
  AdminSalesBoardColumnResponse,
  AdminSalesOptionRefResponse,
} from '@ogonggo/api/src/admin';
import { useMoveSalesBoardCard } from '@/entities/sales-board/api/useSalesBoard';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { salesStageStyle } from '@/entities/sales-option/model/stageStyle';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';
import {
  type BoardLead,
  daysBetween,
  nextActionState,
  shortDate,
  sortByNextAction,
} from '../model/board';

/** 끌어 놓을 때 옮기는 값의 종류. 다른 곳에서 끌어온 글자·파일을 카드로 받지 않으려고 따로 둔다. */
const DRAG_TYPE = 'application/x-ogonggo-sales-lead';

/**
 * 칸반 보기(시안 v13 ①). 칸은 단계 옵션을 서버 순서대로 놓는다(시작 전이 맨 왼쪽). 단계는 운영자가 설정에서 바꾼다.
 * 칸 순서는 보드 응답의 `columns` 를 따르고, 아직 없으면 단계 옵션 목록으로 그린다. 단계 수가 정해져 있지 않아 칸은 너비를
 * 고정하고 넘치면 옆으로 넘긴다.
 *
 * 판은 화면 높이에 맞추고 칸마다 따로 세로로 스크롤한다(칸 머리는 위에 남는다). 칸이 카드 수만큼 늘어나면 긴 칸을 내려 보는
 * 동안 다른 칸이 화면 위로 사라져 끌어 놓을 곳이 없었다(2026-12-07 사용자). 칸 전체가 놓는 자리라 빈 곳 어디에 놓아도 된다.
 *
 * 리드와 고객사 카드를 한 판에 그리고, 고객사 카드에는 `고객사` 글자를 붙인다. 카드를 다른 칸에 끌어 놓으면 단계만 바뀌고
 * 구분은 그대로다. 칸 안은 다음 액션일이 가까운 순이다.
 *
 * 칸 머리의 수와 금액은 지금 보이는 카드로 센다. 팔로업 보기는 화면에서 카드를 거르므로 서버의 칸 합계와 다를 수 있다.
 *
 * 모양은 시안을 따른다 — 회색 칸, 흰 카드, 위에 칩, `회사 - 사람`(사람 굵게), 아래 `다음:` 알약(오늘·지남이면 주황).
 */
export function KanbanView({
  leads,
  columns,
  today,
  onOpen,
}: {
  leads: BoardLead[];
  columns?: AdminSalesBoardColumnResponse[];
  today: string;
  onOpen: (salesLeadId: number) => void;
}) {
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const move = useMoveSalesBoardCard();
  const stages = useSalesOptions('STAGE').data ?? [];
  // 서버가 이미 시작 전을 맨 앞에 주지만, 순서가 어긋나도 시작 전이 맨 왼쪽에 오게 한 번 더 세운다. 나머지 순서는 그대로다.
  const stageColumns = [
    ...(columns?.map((column) => ({
      id: column.stageOptionId,
      name: column.name,
      fixedFirst: column.fixedFirst,
    })) ?? stages),
  ].sort((a, b) => Number(b.fixedFirst) - Number(a.fixedFirst));

  const drop = (event: DragEvent, stage: AdminSalesOptionRefResponse) => {
    event.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const salesLeadId = Number(event.dataTransfer.getData(DRAG_TYPE));
    const lead = leads.find((row) => row.id === salesLeadId);
    if (lead && lead.stage.id !== stage.id) move.mutate({ salesLeadId, stage });
  };

  return (
    <>
      {move.isError ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(move.error) ?? '단계를 바꾸지 못했습니다. 원래 칸으로 되돌렸습니다.'}
        </Callout>
      ) : null}
      {/* 높이는 판 위(제목·입력줄·필터)를 뺀 화면 높이쯤이다. 위가 더 길어져도 판이 화면보다 작아 한 번에 다 보인다. */}
      <div className="flex h-[calc(100vh-15rem)] min-h-96 gap-2 overflow-x-auto pb-4">
        {stageColumns.map((column) => {
          const cards = sortByNextAction(leads.filter((lead) => lead.stage.id === column.id));
          const amount = cards.reduce((sum, lead) => sum + (lead.contract?.amount ?? 0), 0);
          const isTarget = dragOver === column.id;
          return (
            <section
              key={column.id}
              aria-label={column.name}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                event.preventDefault();
                setDragOver(column.id);
              }}
              onDragLeave={(event) => {
                // 칸 안의 카드 위로 옮겨 갈 때도 dragleave 가 난다. 칸을 정말 벗어났을 때만 강조를 끈다.
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                setDragOver((current) => (current === column.id ? null : current));
              }}
              onDrop={(event) => drop(event, { id: column.id, name: column.name })}
              className={cn(
                'flex w-56 shrink-0 flex-col gap-2 rounded-xl p-2 transition-colors',
                isTarget ? 'bg-blue-50 outline-2 outline-blue-300' : 'bg-gray-100',
              )}
            >
              <h2 className="flex items-center gap-1.5 px-0.5 pt-0.5 pb-1 text-[13px] font-bold text-gray-900">
                <span
                  aria-hidden
                  className={cn('size-2 rounded-full', salesStageStyle(stages, column.id).dot)}
                />
                <span className="truncate">{column.name}</span>
                <span className="font-normal text-gray-500">{cards.length}</span>
                {amount > 0 ? (
                  <span className="ml-auto shrink-0 text-xs font-normal text-gray-500">
                    {formatCount(amount)}원
                  </span>
                ) : null}
              </h2>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                {cards.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 px-2 py-6 text-center text-xs text-gray-400">
                    {isTarget ? '여기에 놓기' : '카드를 끌어 놓으면 이 단계로 옮겨요'}
                  </p>
                ) : (
                  cards.map((lead) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      today={today}
                      stages={stageColumns}
                      dragging={draggingId === lead.id}
                      saving={move.isPending && move.variables?.salesLeadId === lead.id}
                      onDragStart={() => setDraggingId(lead.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOver(null);
                      }}
                      onOpen={() => onOpen(lead.id)}
                      onMove={(stage) => move.mutate({ salesLeadId: lead.id, stage })}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function LeadCard({
  lead,
  today,
  stages,
  dragging,
  saving,
  onDragStart,
  onDragEnd,
  onOpen,
  onMove,
}: {
  lead: BoardLead;
  today: string;
  stages: AdminSalesOptionRefResponse[];
  dragging: boolean;
  saving: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onMove: (stage: AdminSalesOptionRefResponse) => void;
}) {
  const state = nextActionState(lead, today);
  const overdueDays =
    state === 'overdue' && lead.scheduledNote?.date
      ? daysBetween(lead.scheduledNote?.date, today)
      : 0;

  // 끌어 놓을 칸이 멀거나 안 보여도 옮길 수 있게 카드 아래에 단계 드롭다운을 둔다(2026-12-07 사용자). 버튼 안에는 드롭다운을
  // 넣을 수 없어 카드 틀은 끄는 `div` 이고, 누르면 상세가 뜨는 버튼과 드롭다운이 나란히 그 안에 있다.
  return (
    <div
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, String(lead.id));
        event.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        'flex shrink-0 flex-col rounded-lg border border-gray-200 bg-white',
        'transition-shadow hover:shadow-sm',
        dragging && 'opacity-40',
        saving && 'animate-pulse',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex cursor-grab flex-col gap-1.5 p-2.5 pb-2 text-left active:cursor-grabbing"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex min-w-0 items-center gap-1">
            {/* 리드와 한 판에 섞이므로 고객사는 글자로 구분한다. 리드는 기본이라 따로 적지 않는다. */}
            {lead.kind === 'CUSTOMER' ? (
              <Chip className="shrink-0 bg-blue-50 text-blue-700">고객사</Chip>
            ) : null}
            {lead.source ? <Chip>{lead.source.name}</Chip> : null}
          </span>
          {/* 보드 카드는 회원 연결 여부만 준다. 후보는 상세에서 본다. */}
          {lead.memberLinked ? (
            <Chip className="bg-emerald-50 text-emerald-700">가입됨</Chip>
          ) : null}
        </div>

        <p className="text-[13px] leading-snug text-gray-900">
          {lead.companyName}
          {lead.name ? (
            <>
              {' - '}
              <b className="font-bold">{lead.name}</b>
            </>
          ) : null}
        </p>
        {lead.title ? <p className="-mt-1 text-xs text-gray-500">{lead.title}</p> : null}

        <p className="text-[11px] text-gray-500">
          마지막 컨택 {lead.lastContactedDate ? shortDate(lead.lastContactedDate) : '없음'}
        </p>

        {state === 'none' ? null : (
          <p
            className={cn(
              'rounded-md px-2 py-1 text-xs',
              state === 'overdue' || state === 'today'
                ? 'bg-orange-100 font-semibold text-orange-800'
                : 'bg-gray-100 text-gray-700',
            )}
          >
            다음:{' '}
            {[
              lead.scheduledNote?.date ? shortDate(lead.scheduledNote?.date) : null,
              lead.scheduledNote?.content,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        )}
        {state === 'overdue' ? (
          <p className="rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
            팔로업 {overdueDays}일 지남
          </p>
        ) : null}
      </button>
      <Select
        aria-label={`${lead.companyName} 단계 옮기기`}
        options={stages.map((stage) => ({ value: String(stage.id), label: stage.name }))}
        value={String(lead.stage.id)}
        onChange={(event) => {
          const stage = stages.find((item) => String(item.id) === event.target.value);
          if (stage) onMove({ id: stage.id, name: stage.name });
        }}
        className="mx-2.5 mb-2.5 h-7 border-gray-200 px-2 text-xs text-gray-600"
      />
    </div>
  );
}

function Chip({ className, children }: { className?: string; children: string }) {
  return (
    <span
      className={cn(
        'truncate rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600',
        className,
      )}
    >
      {children}
    </span>
  );
}
