import { useState, type DragEvent } from 'react';
import { Callout, cn } from '@ogonggo/ui';
import {
  type SalesLeadStage,
  useMoveSalesLeadStage,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_STAGE_OPTIONS,
  salesLeadSourceLabel,
  salesLeadStageStyle,
} from '@/entities/sales-lead/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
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
 * 칸반 보기(시안 v13 ①). 칸은 지금 백엔드 단계(발굴·컨택·응답·미팅·제안·보류)다. 시안의 계약 이후 칸(계약·결제 대기 ~
 * 정산 완료)은 백엔드에 단계가 없어 두지 않았다. 카드를 다른 칸에 끌어 놓으면 단계가 바뀐다. 칸 안은 다음 액션일이
 * 가까운 순이다.
 *
 * 모양은 시안을 따른다 — 회색 칸, 흰 카드, 위에 칩, `회사 - 사람`(사람 굵게), 아래 `다음:` 알약(오늘·지남이면 주황).
 */
export function KanbanView({
  leads,
  today,
  onOpen,
}: {
  leads: BoardLead[];
  today: string;
  onOpen: (salesLeadId: number) => void;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const move = useMoveSalesLeadStage();

  const drop = (event: DragEvent, stage: SalesLeadStage) => {
    event.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const salesLeadId = Number(event.dataTransfer.getData(DRAG_TYPE));
    const lead = leads.find((row) => row.id === salesLeadId);
    if (lead && lead.stage !== stage) move.mutate({ salesLeadId, stage });
  };

  return (
    <>
      {move.isError ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(move.error) ?? '단계를 바꾸지 못했습니다. 원래 칸으로 되돌렸습니다.'}
        </Callout>
      ) : null}
      <div className="grid grid-cols-[repeat(5,minmax(13rem,1fr))] items-start gap-2 overflow-x-auto pb-4">
        {SALES_LEAD_STAGE_OPTIONS.map((column) => {
          const cards = sortByNextAction(leads.filter((lead) => lead.stage === column.value));
          const isTarget = dragOver === column.value;
          return (
            <section
              key={column.value}
              aria-label={column.label}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                event.preventDefault();
                setDragOver(column.value);
              }}
              onDragLeave={(event) => {
                // 칸 안의 카드 위로 옮겨 갈 때도 dragleave 가 난다. 칸을 정말 벗어났을 때만 강조를 끈다.
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                setDragOver((current) => (current === column.value ? null : current));
              }}
              onDrop={(event) => drop(event, column.value)}
              className={cn(
                'flex min-h-[32rem] flex-col gap-2 rounded-xl p-2 transition-colors',
                isTarget ? 'bg-blue-50 outline-2 outline-blue-300' : 'bg-gray-100',
              )}
            >
              <h2 className="flex items-center gap-1.5 px-0.5 pt-0.5 pb-1 text-[13px] font-bold text-gray-900">
                <span
                  aria-hidden
                  className={cn('size-2 rounded-full', salesLeadStageStyle(column.value).dot)}
                />
                {column.label}
                <span className="font-normal text-gray-500">{cards.length}</span>
              </h2>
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
                    dragging={draggingId === lead.id}
                    saving={move.isPending && move.variables?.salesLeadId === lead.id}
                    onDragStart={() => setDraggingId(lead.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOver(null);
                    }}
                    onOpen={() => onOpen(lead.id)}
                  />
                ))
              )}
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
  dragging,
  saving,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  lead: BoardLead;
  today: string;
  dragging: boolean;
  saving: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const state = nextActionState(lead, today);
  const overdueDays =
    state === 'overdue' && lead.nextScheduledNote?.date
      ? daysBetween(lead.nextScheduledNote?.date, today)
      : 0;

  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, String(lead.id));
        event.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={cn(
        'flex cursor-grab flex-col gap-1.5 rounded-lg border border-gray-200 bg-white p-2.5 text-left',
        'transition-shadow hover:shadow-sm active:cursor-grabbing',
        dragging && 'opacity-40',
        saving && 'animate-pulse',
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        {lead.source ? <Chip>{salesLeadSourceLabel(lead.source)}</Chip> : <span />}
        {lead.memberStatus === 'LINKED' ? (
          <Chip className="bg-emerald-50 text-emerald-700">가입됨</Chip>
        ) : lead.memberStatus === 'CANDIDATE' || lead.memberStatus === 'COMPANY_CANDIDATE' ? (
          <Chip className="bg-amber-50 text-amber-700">회원 후보</Chip>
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
            lead.nextScheduledNote?.date ? shortDate(lead.nextScheduledNote?.date) : null,
            lead.nextScheduledNote?.content,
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
