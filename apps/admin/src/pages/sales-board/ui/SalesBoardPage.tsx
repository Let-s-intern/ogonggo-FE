import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout, Modal, Select, cn } from '@ogonggo/ui';
import { type SalesBoardFilters, useSalesBoard } from '@/entities/sales-board/api/useSalesBoard';
import { useSalesDealOptions, useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import {
  type DealBoardFilters,
  matchesDeal,
  matchesLeadCard,
} from '@/entities/sales-deal/model/board';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { useSalesManagerOptions } from '@/entities/sales-lead/api/useSalesLeads';
import { SALES_LEAD_KIND_OPTIONS, todayInSeoul } from '@/entities/sales-lead/model/labels';
import { FollowUpChip } from '@/entities/sales-lead/ui/FollowUpChip';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { salesOptionChoices } from '@/entities/sales-option/model/options';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { SearchBox } from '@/widgets/list-toolbar';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { SalesLeadTable } from '@/widgets/sales-lead-table';
import { CALENDAR_SCALES, CalendarView, type CalendarScale } from './CalendarView';
import { DealListView } from './DealListView';
import { KanbanBoard } from './KanbanBoard';
import { recentQuarters } from '@/entities/sales-board/model/board';
import { NoteBar } from './NoteBar';

const VIEWS = [
  { value: 'kanban', label: '칸반' },
  { value: 'list', label: '목록' },
  { value: 'calendar', label: '캘린더' },
  { value: 'revenue', label: '매출' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/** `목록` 보기의 탭(2026-12-17 사용자). 딜이 기본이고 리드는 `?list=lead` 다. */
const LIST_TABS = [
  { value: 'deal', label: '세일즈(딜)' },
  { value: 'lead', label: '리드' },
] as const;
type ListTab = (typeof LIST_TABS)[number]['value'];

/** 값이 정해진 드롭다운은 파란 값으로, 아니면 회색 라벨로 둔다(리드·고객사 목록과 같다). */
const SELECT_UNSET = 'text-gray-500';
const SELECT_SET = 'border-transparent bg-blue-50 font-semibold text-blue-500';

/** 보드 카드를 거르지 않고 받는 필터. */
const ALL_LEADS: SalesBoardFilters = {
  kind: '',
  stageOptionId: '',
  sourceOptionId: '',
  categoryOptionId: '',
  managerUserId: '',
  quarter: '',
  keyword: '',
};

/**
 * 비즈니스 > 세일즈 > 세일즈 보드(시안 v13 ①⑤). 딜 중심이다(PRD `prd-sales-deal-board.md`) — 칸반 카드 하나가 딜 하나이고 칸은
 * 딜 단계다. 첫 칸 `시작 전` 에는 리드·고객사 카드도 있다(`KanbanView`). 칸반 위 탭으로 운영자가 만든 칸반(딜 담당자·선택
 * 속성으로 나눔, `?kanban=`)을 고른다(`KanbanBoard`). 보기들이 필터(검색어·구분·카테고리·담당자·분기)와 `오늘 팔로업`(`?followUp=1`)을 함께 쓴다. 딜은 한 번에 전부
 * 받고(`entities/sales-deal`) 필터는 화면이 건다(`matchesDeal`). 팔로업은 리드의 예정 메모라 보드 카드(리드마다 하나, 보드 API)의
 * 예정이 오늘까지인 리드의 딜을 고른다. 보기·필터·열린 리드·딜은 주소(`?view=`·`?kind=`·`?categoryOptionId=`·`?managerUserId=`·
 * `?quarter=`·`?keyword=`·`?lead=`·`?deal=`)에 둬서 새로고침해도 남는다. 캘린더의 주간·타임라인도 `?calendar=week`·`?calendar=timeline` 으로 남는다. 기본
 * 보기는 칸반, 캘린더는 월간이다. 단계 필터는 없다 — 칸반의 칸이 단계다.
 *
 * 카드·행·일정을 누르면 리드 목록과 같은 상세 모달(⑦)이 뜬다. 딜 카드·딜 표 행·캘린더 딜 항목은 같은 상세의 딜 보기(`?deal=` 만, 리드 머리와 그 딜과 그 딜의 메모만)를 열고, 그 안 `크게 보기` 가 전체 상세(`?lead=&deal=`, 그 딜 펼침)로 바꾼다. 맨 위
 * 입력줄(②③④)은 메모를 AI 로 정리해 기록·다음 액션을 한 번에 저장한다(`NoteBar`). 대상은 리드다.
 *
 * `목록` 보기(`?view=list`)는 `세일즈(딜)`·`리드` 두 탭이다(2026-12-17 사용자). 딜 탭은 노션식 딜 표(`DealListView`)이고, 리드
 * 탭(`?list=lead`)은 회원·리드·고객사 페이지 리드 탭과 같은 리드 표(`SalesLeadTable`, 구분 리드)다. 리드 탭은 표의 필터·정렬을
 * 쓰고 보드 필터를 걸지 않아 필터 막대와 딜 건수를 감춘다. 행의 `열기` 는 이 페이지의 리드 상세(`?lead=`)를 연다. 고객사 표는
 * 회원·리드·고객사 페이지의 고객사 탭에만 있다.
 *
 * `매출` 탭(`?view=revenue`, 2026-12-09 사용자)은 결제 완료 딜의 실제 매출만 보는 대시보드다(딜 표와
 * CSV 가져오기는 `목록` 탭). 페이지가 페이지를 가져오지 않도록 라우트가
 * 패널을 넘긴다(`revenuePanel`). 그 탭에서는 보드 필터 막대와 딜 건수를 감추고, 보드 카드를 기다리지 않고 그린다. 메모
 * 입력줄과 리드 상세 모달(`?lead=`)은 그대로 쓴다.
 */
export function SalesBoardPage({ revenuePanel }: { revenuePanel: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  // 예전 주소에 남은 단계·첫 연락 수단 값으로 몰래 거르지 않게 읽지 않는다.
  const filters: DealBoardFilters = {
    keyword: searchParams.get('keyword') ?? '',
    kind: searchParams.get('kind') ?? '',
    categoryOptionId: searchParams.get('categoryOptionId') ?? '',
    managerUserId: searchParams.get('managerUserId') ?? '',
    quarter: searchParams.get('quarter') ?? '',
  };
  const view: View = VIEWS.some((item) => item.value === searchParams.get('view'))
    ? (searchParams.get('view') as View)
    : 'kanban';
  const listTab: ListTab = searchParams.get('list') === 'lead' ? 'lead' : 'deal';
  // 리드 목록은 보드 필터·딜 건수와 상관없다(매출 탭처럼 감춘다).
  const leadList = view === 'list' && listTab === 'lead';
  const calendarScale: CalendarScale =
    CALENDAR_SCALES.find((item) => item.value === searchParams.get('calendar'))?.value ?? 'month';
  const openLeadId = Number(searchParams.get('lead'));
  const openDealId = Number(searchParams.get('deal'));
  // 팔로업 보기는 주소에 둔다. 리드 목록의 `오늘 팔로업` 칩이 이 보기로 바로 온다.
  const followUpOnly = searchParams.get('followUp') === '1';
  const [isAdding, setIsAdding] = useState(false);

  // 보드 카드는 리드마다 하나다. 입력줄의 대상 고르기와 팔로업(리드의 예정)에 쓰여 필터 없이 전부 받는다.
  const { data: board, isPending: boardPending, isError: boardError } = useSalesBoard(ALL_LEADS);
  const { data: deals = [], isPending, isError } = useSalesDeals();
  const { options: dealOptions } = useSalesDealOptions();
  const { data: categoryOptions } = useSalesOptions('CATEGORY');
  const { data: managerOptions } = useSalesManagerOptions();
  const today = todayInSeoul();

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };
  /** 리드 상세를 연다. 딜을 주면 그 딜을 펼친다. */
  const open = (salesLeadId: number, salesDealId?: number) => {
    const next = new URLSearchParams(window.location.search);
    next.set('lead', String(salesLeadId));
    if (salesDealId) next.set('deal', String(salesDealId));
    else next.delete('deal');
    setSearchParams(next);
  };
  const close = () => {
    const next = new URLSearchParams(window.location.search);
    next.delete('lead');
    next.delete('deal');
    setSearchParams(next);
  };

  const leads = board?.cards ?? [];
  // 카드의 예정은 오늘 이후 가장 이른 것, 없으면 가장 최근에 지난 것이라(서버 규칙) 날짜가 오늘까지면 할 일이다.
  // 예정 메모가 없으면 서버는 `null` 을 준다(생성 타입은 `undefined` 만 적는다). 둘 다 없음으로 본다.
  const dueLeadIds = new Set(
    leads
      .filter((card) => card.scheduledNote != null && card.scheduledNote.date <= today)
      .map((card) => card.id),
  );
  const overdueLeadIds = new Set(
    leads
      .filter((card) => card.scheduledNote != null && card.scheduledNote.date < today)
      .map((card) => card.id),
  );
  const matched = deals.filter((deal) => matchesDeal(deal, filters));
  const dueCount = matched.filter((deal) => dueLeadIds.has(deal.salesLeadId)).length;
  const overdueCount = matched.filter((deal) => overdueLeadIds.has(deal.salesLeadId)).length;
  const visible = followUpOnly
    ? matched.filter((deal) => dueLeadIds.has(deal.salesLeadId))
    : matched;
  // `시작 전` 칸과 리드 칸반의 리드 카드. 검색·구분·카테고리만 건다(담당자·분기는 딜의 값이다). 팔로업 보기면 팔로업 리드만 남긴다.
  const leadCards = leads.filter(
    (card) => matchesLeadCard(card, filters) && (!followUpOnly || dueLeadIds.has(card.id)),
  );
  // 캘린더의 딜 없는 예정 메모도 같은 리드만 보인다.
  const leadCardIds = new Set(leadCards.map((card) => card.id));
  /** 딜 보기(`?deal=` 만). 칸반 딜 카드·딜 표 행·캘린더 딜 항목이 연다. `크게 보기` 는 여기에 리드 id 를 더한다. */
  const openDealView = (salesDealId: number) => {
    const next = new URLSearchParams(window.location.search);
    next.delete('lead');
    next.set('deal', String(salesDealId));
    setSearchParams(next);
  };
  const openDeal = (deal: SalesDeal) => openDealView(deal.id);
  const hasLead = Number.isInteger(openLeadId) && openLeadId > 0;
  const hasDeal = Number.isInteger(openDealId) && openDealId > 0;
  // 딜 보기의 리드는 딜 목록에서 찾는다. 목록을 받기 전에는 아무것도 띄우지 않는다.
  const viewedDeal = !hasLead && hasDeal ? deals.find((deal) => deal.id === openDealId) : undefined;
  /** 드롭다운 하나. 고르지 않았을 때는 첫 선택지(빈 값)가 칸 이름이다. */
  const filterSelect = (
    key: keyof DealBoardFilters,
    label: string,
    options: { value: string; label: string }[],
    width = 'w-32',
  ) => (
    <Select
      options={[{ value: '', label }, ...options]}
      value={filters[key]}
      onChange={(event) => setParam(key, event.target.value)}
      aria-label={label}
      className={cn('h-9 text-sm', width, filters[key] ? SELECT_SET : SELECT_UNSET)}
    />
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900">세일즈 보드</h1>
        <span className="text-sm text-gray-500">
          {!isPending && view !== 'revenue' && !leadList ? `딜 ${visible.length}건` : ''}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div role="tablist" aria-label="보기" className="flex h-9 rounded-lg bg-gray-100 p-[3px]">
            {VIEWS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={view === item.value}
                onClick={() => setParam('view', item.value === 'kanban' ? '' : item.value)}
                className={cn(
                  // 바깥 상자를 옆 `+ 리드 추가`(`Button size="sm"`)와 같은 h-9 로 두고 버튼은 그 안을 채운다.
                  'h-full rounded-md px-3 text-[13px] transition-colors',
                  view === item.value
                    ? 'bg-white font-bold text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => setIsAdding(true)}>
            + 리드 추가
          </Button>
        </div>
      </div>

      <NoteBar leads={leads} today={today} />

      {view === 'list' ? (
        <div
          role="tablist"
          aria-label="목록 종류"
          className="mb-3 flex gap-1 border-b border-gray-200"
        >
          {LIST_TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={listTab === item.value}
              onClick={() => setParam('list', item.value === 'deal' ? '' : item.value)}
              className={cn(
                // 칸반 탭(`KanbanBoard`)과 같은 모양이다.
                '-mb-px h-11 shrink-0 rounded-t-md border-b-2 px-3 text-base transition-colors',
                listTab === item.value
                  ? 'border-blue-500 font-semibold text-blue-500'
                  : 'border-transparent font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-900',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={cn(
          'mb-3 flex flex-wrap items-center gap-2',
          (view === 'revenue' || leadList) && 'hidden',
        )}
      >
        <div className="w-80">
          <SearchBox
            value={filters.keyword}
            onSubmit={(value) => setParam('keyword', value)}
            placeholder="딜 이름·회사·담당자 검색"
          />
        </div>
        {filterSelect('kind', '구분', SALES_LEAD_KIND_OPTIONS, 'w-28')}
        {filterSelect('categoryOptionId', '카테고리', salesOptionChoices(categoryOptions ?? []))}
        {filterSelect('managerUserId', '담당자', managerOptions ?? [])}
        {filterSelect('quarter', '분기', recentQuarters(today), 'w-36')}
        <FollowUpChip
          dueCount={dueCount}
          overdueCount={overdueCount}
          pressed={followUpOnly}
          onClick={() => setParam('followUp', followUpOnly ? '' : '1')}
        />
      </div>

      {view === 'revenue' ? (
        revenuePanel
      ) : leadList ? (
        boardError ? (
          <Callout tone="error">리드를 불러오지 못했습니다.</Callout>
        ) : boardPending ? (
          <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
        ) : (
          <SalesLeadTable
            kind="LEAD"
            leads={leads.filter((card) => card.kind === 'LEAD')}
            today={today}
            onOpen={open}
          />
        )
      ) : isError ? (
        <Callout tone="error">딜을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : view === 'list' ? (
        <DealListView deals={visible} onOpenLead={open} onOpenDeal={openDeal} />
      ) : view === 'calendar' ? (
        <CalendarView
          deals={visible}
          allDeals={deals}
          showLead={(salesLeadId) => leadCardIds.has(salesLeadId)}
          today={today}
          scale={calendarScale}
          onScaleChange={(scale) => setParam('calendar', scale === 'month' ? '' : scale)}
          onOpen={(salesLeadId, salesDealId) =>
            salesDealId ? openDealView(salesDealId) : open(salesLeadId)
          }
        />
      ) : (
        <KanbanBoard
          deals={visible}
          leads={leadCards}
          options={dealOptions}
          managers={(managerOptions ?? []).map((option) => ({
            key: option.value,
            name: option.label,
          }))}
          today={today}
          kanbanId={searchParams.get('kanban') ?? ''}
          onKanbanChange={(id) => setParam('kanban', id)}
          onOpen={openDeal}
          onOpenLead={open}
        />
      )}

      {hasLead ? (
        <SalesLeadDetailDialog
          salesLeadId={openLeadId}
          salesDealId={hasDeal ? openDealId : undefined}
          onClose={close}
          onOpenLead={open}
        />
      ) : viewedDeal ? (
        <SalesLeadDetailDialog
          salesLeadId={viewedDeal.salesLeadId}
          salesDealId={viewedDeal.id}
          dealView
          onExpand={() => open(viewedDeal.salesLeadId, viewedDeal.id)}
          onClose={close}
          onOpenLead={open}
        />
      ) : hasDeal && !isPending ? (
        <Modal open title="딜" onClose={close} className="w-[min(28rem,calc(100vw-2rem))]">
          <Callout tone="error">딜을 찾을 수 없습니다. 지웠거나 없는 딜이에요.</Callout>
        </Modal>
      ) : null}
      {isAdding ? <SalesLeadFormModal onClose={() => setIsAdding(false)} onSaved={open} /> : null}
    </>
  );
}
