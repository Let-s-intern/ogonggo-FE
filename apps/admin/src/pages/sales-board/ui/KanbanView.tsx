import { useState, type DragEvent } from 'react';
import { Button, Callout, Input, Modal, Select, cn } from '@ogonggo/ui';
import {
  useCreateSalesDeal,
  useSalesDealTable,
  useUpdateSalesDeal,
} from '@/entities/sales-deal/api/useSalesDeals';
import {
  type BoardLeadCard,
  dealProductName,
  defaultDealName,
  sortBoardDeals,
  sortLeadCards,
} from '@/entities/sales-deal/model/board';
import {
  type DefaultKanbanSettings,
  MANAGER_GROUP,
  STAGE_GROUP,
  visibleStages,
} from '@/entities/sales-deal/model/kanban';
import { CATEGORY_GROUP, KIND_GROUP } from '@/entities/sales-deal/model/leadKanban';
import {
  type SalesDeal,
  type SalesDealOptions,
  type SalesDealStageOption,
  dealAmount,
} from '@/entities/sales-deal/model/types';
import { salesLeadKindLabel } from '@/entities/sales-lead/model/labels';
import { type BoardLead, nextActionState, shortDate } from '@/entities/sales-board/model/board';
import { NewDealForm } from '@/features/sales-deal-create';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';

/** 끌어 놓을 때 옮기는 값의 종류. 다른 곳에서 끌어온 글자·파일을 카드로 받지 않으려고 따로 둔다. 커스텀 칸반도 쓴다. */
export const DRAG_TYPE = 'application/x-ogonggo-sales-deal';
/** 리드·고객사 카드를 끌 때 옮기는 값의 종류. 리드 칸반(`LeadKanbanView`)도 쓴다. */
export const LEAD_DRAG_TYPE = 'application/x-ogonggo-sales-lead';
/** `시작 전` 칸에 한 번에 그리는 리드 카드 수. `더 보기` 로 이만큼씩 늘린다. */
const LEAD_PAGE = 30;

/** `시작 전` 칸에서 리드 카드를 나누는 묶음(2026-12-09 사용자). 묶음마다 건수와 `더 보기` 를 따로 둔다. */
const LEAD_GROUPS = [
  { kind: 'LEAD', label: '리드' },
  { kind: 'CUSTOMER', label: '고객사' },
] as const;

/**
 * 칸반 보기(시안 v13 ①, 딜 중심 PRD `prd-sales-deal-board.md` 3장). 카드 하나가 딜 하나이고, 칸은 딜 단계를 선택지 순서대로
 * 놓는다. 단계는 회원·리드·고객사 페이지 옵션 설정의 `딜 단계` 탭이나 딜 표 단계 컬럼 메뉴에서 운영자가 바꾼다. 단계 수가 정해져 있지 않아 칸은 너비를
 * 고정하고 넘치면 옆으로 넘긴다.
 *
 * 판은 화면 높이에 맞추고 칸마다 따로 세로로 스크롤한다(칸 머리는 위에 남는다). 칸이 카드 수만큼 늘어나면 긴 칸을 내려 보는
 * 동안 다른 칸이 화면 위로 사라져 끌어 놓을 곳이 없었다(2026-12-07 사용자). 칸 전체가 놓는 자리라 빈 곳 어디에 놓아도 된다.
 *
 * - 카드: 딜 이름, `회사 - 사람`, 상품(딜 표의 `유형`·`상품` 선택 속성, 없으면 생략), 금액, 결제 완료 표시. 금액과 결제
 *   완료는 연결한 광고 계약의 것이다(LC-3740). 계약이 없으면 `금액 없음` 이다. 누르면 그 딜의 딜 보기(`?deal=`)가 열린다
 *   (`onOpen`).
 * - 옮기기: 카드를 다른 칸에 끌어 놓거나 카드 아래 단계 드롭다운으로 고르면 딜 PATCH(`stageId`)로 저장한다. 서버가 그 리드
 *   타임라인에 딜 변경 메모를 남긴다. 놓자마자 새 칸에 보이고(낙관적) 실패하면 되돌린다.
 * - 칸 맨 위 `+ 딜 추가` 는 그 칸의 단계로 시작하는 새 딜 폼을 띄운다. 리드를 먼저 고른다.
 * - 칸 안은 만든 순(최근 먼저)이다(딜 기간이 없어졌다, LC-3740). 칸 머리의 수는 지금 보이는 딜 카드로 센다. 칸 머리 금액은 두지 않는다(2026-12-08 사용자).
 * - 첫 칸(`시작 전`)에는 딜 카드 아래에 리드 카드와 고객사 카드를 묶음을 나눠 둔다(2026-12-09 사용자). 리드 카드를 다른 단계 칸에 놓으면 딜 이름을
 *   적는 작은 창이 뜨고, 확인하면 그 리드에 놓은 칸 단계의 딜을 만든다. 리드 카드는 딜을 만든 뒤에도 남는다(리드 하나에 딜 여럿).
 *   누르면 리드 상세가 열린다. 묶음마다 마지막 컨택이 늦은 순으로 30장씩 그리고 `더 보기` 로 늘린다.
 * - 칸 순서와 숨김은 기본 칸반 설정(`settings`, 2026-12-14 사용자)을 따른다. 리드 카드는 순서와 상관없이 단계 선택지의 첫
 *   단계 칸에 놓이고, 그 칸을 숨기면 보이지 않는다. 카드의 단계 드롭다운은 숨긴 단계까지 모두 보인다.
 */
export function KanbanView({
  deals,
  leads,
  options,
  settings,
  today,
  onOpen,
  onOpenLead,
}: {
  deals: SalesDeal[];
  /** `시작 전` 칸의 리드 카드. 보드 필터를 건 뒤다. */
  leads: BoardLead[];
  options: SalesDealOptions;
  /** 기본 칸반 설정(칸 순서·숨김). */
  settings: DefaultKanbanSettings;
  today: string;
  onOpen: (deal: SalesDeal) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [adding, setAdding] = useState<SalesDealStageOption | null>(null);
  const [naming, setNaming] = useState<{
    lead: BoardLeadCard;
    stage: SalesDealStageOption;
  } | null>(null);
  const [leadLimits, setLeadLimits] = useState({ LEAD: LEAD_PAGE, CUSTOMER: LEAD_PAGE });
  const update = useUpdateSalesDeal();
  const properties = useSalesDealTable().data?.properties ?? [];
  const stages = options.stages;
  const firstStageId = stages[0]?.id;
  const shown = visibleStages(stages, settings);
  const leadCards = sortLeadCards(leads);

  const move = (deal: SalesDeal, stageId: string) => {
    if (deal.stageId !== stageId) update.mutate({ id: deal.id, fields: { stageId } });
  };
  const drop = (event: DragEvent, stage: SalesDealStageOption) => {
    event.preventDefault();
    setDragOver(null);
    setDraggingId(null);
    const leadId = Number(event.dataTransfer.getData(LEAD_DRAG_TYPE));
    if (leadId) {
      const lead = leads.find((card) => card.id === leadId);
      if (lead && stage.id !== firstStageId) setNaming({ lead, stage });
      return;
    }
    const id = Number(event.dataTransfer.getData(DRAG_TYPE));
    const deal = deals.find((row) => row.id === id);
    if (deal) move(deal, stage.id);
  };
  /** 이 칸이 끌고 있는 것을 받는지. 리드 카드는 자기 칸(`시작 전`)에 다시 놓아도 할 일이 없어 받지 않는다. */
  const accepts = (event: DragEvent, stageId: string) =>
    event.dataTransfer.types.includes(DRAG_TYPE) ||
    (event.dataTransfer.types.includes(LEAD_DRAG_TYPE) && stageId !== firstStageId);

  return (
    <>
      {update.isError ? (
        <Callout tone="error" className="mb-3">
          {serverErrorMessage(update.error) ??
            '단계를 바꾸지 못했습니다. 원래 칸으로 되돌렸습니다.'}
        </Callout>
      ) : null}
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">
          보이는 칸이 없어요. 칸반 설정에서 칸을 켜 주세요.
        </p>
      ) : null}
      {/* 높이는 판 위(제목·입력줄·필터)를 뺀 화면 높이쯤이다. 위가 더 길어져도 판이 화면보다 작아 한 번에 다 보인다. */}
      <div className="flex h-[calc(100vh-15rem)] min-h-96 gap-2 overflow-x-auto pb-4">
        {shown.map((stage) => {
          const cards = sortBoardDeals(deals.filter((deal) => deal.stageId === stage.id));
          const stageLeads = stage.id === firstStageId ? leadCards : [];
          const isTarget = dragOver === stage.id;
          return (
            <section
              key={stage.id}
              aria-label={stage.name}
              onDragOver={(event) => {
                if (!accepts(event, stage.id)) return;
                event.preventDefault();
                setDragOver(stage.id);
              }}
              onDragLeave={(event) => {
                // 칸 안의 카드 위로 옮겨 갈 때도 dragleave 가 난다. 칸을 정말 벗어났을 때만 강조를 끈다.
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                setDragOver((current) => (current === stage.id ? null : current));
              }}
              onDrop={(event) => drop(event, stage)}
              className={cn(
                'flex w-56 shrink-0 flex-col gap-2 rounded-xl p-2 transition-colors',
                isTarget ? 'bg-blue-50 outline-2 outline-blue-300' : 'bg-gray-100',
              )}
            >
              <h2 className="flex items-center gap-1.5 px-0.5 pt-0.5 text-[13px] font-bold text-gray-900">
                <span className="truncate">{stage.name}</span>
                <span className="font-normal text-gray-500">{cards.length}</span>
              </h2>
              <button
                type="button"
                onClick={() => setAdding(stage)}
                className="rounded-md px-1.5 py-1 text-left text-xs text-gray-500 hover:bg-gray-200"
              >
                + 딜 추가
              </button>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                {cards.length === 0 && stageLeads.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 px-2 py-6 text-center text-xs text-gray-400">
                    {isTarget ? '여기에 놓기' : '카드를 끌어 놓으면 이 단계로 옮겨요'}
                  </p>
                ) : (
                  cards.map((deal) => (
                    <DealCard
                      key={deal.id}
                      deal={deal}
                      product={dealProductName(deal, properties)}
                      stages={stages}
                      dragging={draggingId === deal.id}
                      saving={update.isPending && update.variables?.id === deal.id}
                      onDragStart={() => setDraggingId(deal.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOver(null);
                      }}
                      onOpen={() => onOpen(deal)}
                      onMove={(stageId) => move(deal, stageId)}
                    />
                  ))
                )}
                {LEAD_GROUPS.map(({ kind, label }) => {
                  const group = stageLeads.filter((lead) => lead.kind === kind);
                  if (group.length === 0) return null;
                  const limit = leadLimits[kind];
                  return (
                    <div key={kind} className="flex flex-col gap-2">
                      <p className="border-t border-gray-300 px-0.5 pt-2 text-[11px] font-semibold text-gray-500">
                        {label} {group.length}
                      </p>
                      {group.slice(0, limit).map((lead) => (
                        <LeadCard
                          key={lead.id}
                          lead={lead}
                          today={today}
                          dashed
                          dragging={draggingId === -lead.id}
                          onDragStart={() => setDraggingId(-lead.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOver(null);
                          }}
                          onOpen={() => onOpenLead(lead.id)}
                        />
                      ))}
                      {group.length > limit ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLeadLimits((current) => ({
                              ...current,
                              [kind]: current[kind] + LEAD_PAGE,
                            }))
                          }
                          className="rounded-md px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-200"
                        >
                          더 보기 ({group.length - limit}장 남음)
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {adding ? (
        <Modal
          open
          title={`새 딜 · ${adding.name}`}
          description="리드·고객사를 먼저 고르세요. 만들면 칸을 비우고 열어 둬 이어서 더할 수 있어요."
          onClose={() => setAdding(null)}
          className="w-[min(56rem,calc(100vw-var(--assistant-width,0px)-2rem))]"
        >
          <NewDealForm stageId={adding.id} onClose={() => setAdding(null)} />
        </Modal>
      ) : null}
      {naming ? (
        <NameDealModal
          lead={naming.lead}
          stage={naming.stage}
          today={today}
          onClose={() => setNaming(null)}
        />
      ) : null}
    </>
  );
}

/**
 * 리드 카드를 단계 칸에 놓았을 때 딜 이름을 적는 작은 창. 기본값은 `<회사명> <올해> <분기>` 라 비어 있지 않다. 확인하면 그
 * 리드에 놓은 칸 단계의 딜을 만들고(서버가 딜 변경 메모 `만듦` 을 남긴다) 닫는다. 취소하면 아무것도 하지 않는다.
 */
function NameDealModal({
  lead,
  stage,
  today,
  onClose,
}: {
  lead: BoardLeadCard;
  stage: SalesDealStageOption;
  today: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(() => defaultDealName(lead.companyName, today));
  const create = useCreateSalesDeal();
  return (
    <Modal
      open
      title={`새 딜 · ${stage.name}`}
      description={`${lead.companyName}${lead.name ? ` - ${lead.name}` : ''} 에 딜을 만듭니다.`}
      onClose={onClose}
      className="w-[min(28rem,calc(100vw-2rem))]"
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || create.isPending) return;
          create.mutate(
            { salesLeadId: lead.id, name: name.trim(), stageId: stage.id },
            { onSuccess: onClose },
          );
        }}
      >
        <Input
          aria-label="딜 이름"
          value={name}
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        {create.isError ? (
          <Callout tone="error">
            {serverErrorMessage(create.error) ?? '딜을 만들지 못했습니다.'}
          </Callout>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" size="sm" disabled={!name.trim() || create.isPending}>
            만들기
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * 리드·고객사 카드. 딜 카드처럼 흰 바탕에 회사명을 굵게 두고(2026-12-17 사용자), 아래에 이름·직함, 구분·영업 단계·카테고리 칩,
 * 다음 예정(없으면 최근 상황) 한 토막, 담당자와 마지막 컨택일을 둔다. 다음 예정이 지났으면 빨강, 오늘이면 주황이다(목록 표의
 * 다음 예정 칸과 같다). 누르면 리드 상세가 열린다.
 *
 * - 기본 칸반의 `시작 전` 칸(`dashed`): 딜 카드 사이에서 딜을 만들 리드라는 것이 보이게 테두리를 점선으로 둔다. 끌어 단계 칸에
 *   놓으면 딜을 만든다.
 * - 리드 칸반(`LeadKanbanView`): 실선이고, 놓은 칸의 값으로 리드를 바꾼다(저장 중이면 `saving`). 칸을 나누는 기준(`groupBy`)의
 *   값은 칸 머리에 있어 카드에서 뺀다.
 */
export function LeadCard({
  lead,
  today,
  dashed = false,
  groupBy,
  dragging,
  saving = false,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  lead: BoardLead;
  today: string;
  dashed?: boolean;
  /** 리드 칸반의 칸 기준. 같은 값의 칩·담당자를 카드에서 뺀다. */
  groupBy?: string;
  dragging: boolean;
  saving?: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const person = [lead.name, lead.title].filter(Boolean).join(' · ');
  const manager = groupBy === MANAGER_GROUP ? undefined : lead.manager?.name;
  const footer = [
    manager,
    lead.lastContactedDate ? `컨택 ${shortDate(lead.lastContactedDate)}` : undefined,
  ].filter(Boolean);
  return (
    <button
      type="button"
      draggable
      data-lead-id={lead.id}
      onDragStart={(event) => {
        event.dataTransfer.setData(LEAD_DRAG_TYPE, String(lead.id));
        event.dataTransfer.effectAllowed = 'copy';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={cn(
        'flex shrink-0 cursor-grab flex-col gap-1.5 rounded-lg border bg-white p-2.5 text-left',
        dashed ? 'border-dashed border-gray-300' : 'border-gray-200',
        'transition-shadow hover:shadow-sm active:cursor-grabbing',
        dragging && 'opacity-40',
        saving && 'animate-pulse',
      )}
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-[13px] leading-snug font-bold text-gray-900">{lead.companyName}</span>
        {person ? <span className="text-xs leading-snug text-gray-600">{person}</span> : null}
      </span>
      <span className="flex flex-wrap items-center gap-1">
        {groupBy === KIND_GROUP ? null : (
          <Chip
            className={
              lead.kind === 'CUSTOMER' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'
            }
          >
            {salesLeadKindLabel(lead.kind)}
          </Chip>
        )}
        {groupBy === STAGE_GROUP ? null : (
          <Chip className="bg-white text-gray-700 ring-1 ring-gray-200 ring-inset">
            {lead.stage.name}
          </Chip>
        )}
        {lead.category && groupBy !== CATEGORY_GROUP ? <Chip>{lead.category.name}</Chip> : null}
      </span>
      <LeadCardNote lead={lead} today={today} />
      {footer.length > 0 ? (
        <span className="text-[11px] text-gray-500">{footer.join(' · ')}</span>
      ) : null}
    </button>
  );
}

/** 리드 카드의 메모 한 토막. 다음 예정이 있으면 그것을, 없으면 최근 상황을 두 줄까지 보인다. */
function LeadCardNote({ lead, today }: { lead: BoardLead; today: string }) {
  const state = nextActionState(lead, today);
  const note = lead.scheduledNote ?? lead.latestNote;
  if (!note) return null;
  const label = lead.scheduledNote
    ? `다음 ${shortDate(note.date)}${state === 'overdue' ? ' 지남' : state === 'today' ? ' 오늘' : ''}`
    : `최근 ${shortDate(note.date)}`;
  return (
    <span className="line-clamp-2 text-xs leading-snug text-gray-700">
      <span
        className={cn(
          'mr-1 text-gray-400',
          state === 'overdue' && 'font-semibold text-red-600',
          state === 'today' && 'font-semibold text-orange-700',
        )}
      >
        {label}
      </span>
      {note.content}
    </span>
  );
}

/** 딜 카드. 기본 칸반과 커스텀 칸반(`CustomKanbanView`)이 같은 카드를 쓴다. */
export function DealCard({
  deal,
  product,
  stages,
  dragging,
  saving,
  onDragStart,
  onDragEnd,
  onOpen,
  onMove,
}: {
  deal: SalesDeal;
  product: string | null;
  stages: SalesDealStageOption[];
  dragging: boolean;
  saving: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onMove: (stageId: string) => void;
}) {
  const lead = deal.salesLead;
  const amount = dealAmount(deal);
  const paid = deal.advertisementContract?.paid ?? false;
  // 끌어 놓을 칸이 멀거나 안 보여도 옮길 수 있게 카드 아래에 단계 드롭다운을 둔다(2026-12-07 사용자). 버튼 안에는 드롭다운을
  // 넣을 수 없어 카드 틀은 끄는 `div` 이고, 누르면 상세가 뜨는 버튼과 드롭다운이 나란히 그 안에 있다.
  return (
    <div
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, String(deal.id));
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
        <p className="text-[13px] leading-snug font-bold text-gray-900">{deal.name}</p>
        <p className="text-xs leading-snug text-gray-600">
          {lead.companyName}
          {lead.name ? ` - ${lead.name}` : ''}
        </p>
        {product || paid ? (
          <span className="flex flex-wrap items-center gap-1">
            {product ? <Chip>{product}</Chip> : null}
            {paid ? <Chip className="bg-emerald-50 text-emerald-700">결제 완료</Chip> : null}
          </span>
        ) : null}
        <p className="text-xs text-gray-900 [font-variant-numeric:tabular-nums]">
          {amount == null ? '금액 없음' : `${formatCount(amount)}원`}
        </p>
      </button>
      <Select
        aria-label={`${deal.name} 단계 옮기기`}
        options={stages.map((stage) => ({ value: stage.id, label: stage.name }))}
        value={deal.stageId}
        onChange={(event) => onMove(event.target.value)}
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
