import { useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Button, Callout, Select, cn } from '@ogonggo/ui';
import { type SalesBoardFilters, useSalesBoard } from '@/entities/sales-board/api/useSalesBoard';
import { useSalesManagerOptions } from '@/entities/sales-lead/api/useSalesLeads';
import { SALES_LEAD_KIND_OPTIONS, todayInSeoul } from '@/entities/sales-lead/model/labels';
import { FollowUpChip } from '@/entities/sales-lead/ui/FollowUpChip';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { salesOptionChoices } from '@/entities/sales-option/model/options';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { SalesOptionSettingsModal } from '@/features/sales-option-settings';
import { SearchBox } from '@/widgets/list-toolbar';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { CalendarView, type CalendarScale } from './CalendarView';
import { KanbanView } from './KanbanView';
import { recentQuarters } from '@/entities/sales-board/model/board';
import { NoteBar } from './NoteBar';

const VIEWS = [
  { value: 'kanban', label: '칸반' },
  { value: 'calendar', label: '캘린더' },
  { value: 'revenue', label: '매출' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/** 값이 정해진 드롭다운은 파란 값으로, 아니면 회색 라벨로 둔다(리드·고객사 목록과 같다). */
const SELECT_UNSET = 'text-gray-500';
const SELECT_SET = 'border-transparent bg-blue-50 font-semibold text-blue-500';

/**
 * 비즈니스 > 세일즈 > 세일즈 보드(시안 v13 ①⑤). 리드와 고객사 카드를 칸반·캘린더로 본다(보드 API, `entities/sales-board`).
 * 세 보기가 필터(구분·단계·카테고리·담당자·분기·검색어)와 `오늘 팔로업`(`?followUp=1`)을 함께 쓴다. 필터는 서버가 걸고 팔로업은
 * 받은 카드에서 고른다. 칸반은 카드 목록을, 캘린더는 같은 필터로 보이는 달(주간이면 주)의 캘린더 API 를 읽는다. 보기·필터·열린 카드는 주소(`?view=`·`?kind=`·`?stageOptionId=`·`?categoryOptionId=`·`?managerUserId=`·
 * `?quarter=`·`?keyword=`·`?lead=`)에 둬서 새로고침해도 남는다. 캘린더의 월간·주간도 `?calendar=week` 로 남는다. 기본 보기는 칸반, 캘린더는 월간이다.
 *
 * 카드·행·일정을 누르면 리드 목록과 같은 상세 모달(⑦)이 뜬다. 맨 위 입력줄(②③④)은 메모를 AI 로 정리해 기록·단계·다음 액션을 한 번에
 * 저장한다(`NoteBar`).
 *
 * 노션식 목록 표는 회원·리드·고객사 페이지의 리드·고객사 탭으로 옮겼다(2026-12-09 사용자). 예전 목록 주소(`?view=list`)는
 * 리드 탭으로 보낸다.
 *
 * `매출` 탭(`?view=revenue`, 2026-12-09 사용자)은 딜 기준 매출 대시보드·표다. 페이지가 페이지를 가져오지 않도록 라우트가
 * 패널을 넘긴다(`revenuePanel`). 그 탭에서는 리드 필터 막대와 리드 건수를 감추고, 보드 카드를 기다리지 않고 그린다. 메모
 * 입력줄과 리드 상세 모달(`?lead=`)은 그대로 쓴다.
 */
export function SalesBoardPage({ revenuePanel }: { revenuePanel: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const listRedirect = searchParams.get('view') === 'list';
  const filters: SalesBoardFilters = {
    kind: searchParams.get('kind') ?? '',
    stageOptionId: searchParams.get('stageOptionId') ?? '',
    // 첫 연락 수단은 세일즈 화면에서 숨겨(2026-12-08 사용자) 필터도 없다. 예전 주소에 남은 값으로 몰래 거르지 않게 읽지 않는다.
    sourceOptionId: '',
    categoryOptionId: searchParams.get('categoryOptionId') ?? '',
    managerUserId: searchParams.get('managerUserId') ?? '',
    quarter: searchParams.get('quarter') ?? '',
    keyword: searchParams.get('keyword') ?? '',
  };
  const view: View = VIEWS.some((item) => item.value === searchParams.get('view'))
    ? (searchParams.get('view') as View)
    : 'kanban';
  const calendarScale: CalendarScale = searchParams.get('calendar') === 'week' ? 'week' : 'month';
  const openLeadId = Number(searchParams.get('lead'));
  // 팔로업 보기는 주소에 둔다. 리드 목록의 `오늘 팔로업` 칩이 이 보기로 바로 온다.
  const followUpOnly = searchParams.get('followUp') === '1';
  const [isAdding, setIsAdding] = useState(false);
  const [isSettingOptions, setIsSettingOptions] = useState(false);

  const { data: board, isPending, isError } = useSalesBoard(filters);
  const { data: stageOptions } = useSalesOptions('STAGE');
  const { data: categoryOptions } = useSalesOptions('CATEGORY');
  const { data: managerOptions } = useSalesManagerOptions();
  const today = todayInSeoul();

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };
  const open = (salesLeadId: number) => setParam('lead', String(salesLeadId));

  const all = board?.cards ?? [];
  // 카드의 예정은 오늘 이후 가장 이른 것, 없으면 가장 최근에 지난 것이라(서버 규칙) 날짜가 오늘까지면 할 일이다.
  // 예정 메모가 없으면 서버는 `null` 을 준다(생성 타입은 `undefined` 만 적는다). 둘 다 없음으로 본다.
  const isDue = (card: (typeof all)[number]) =>
    card.scheduledNote != null && card.scheduledNote.date <= today;
  const dueCount = all.filter(isDue).length;
  const overdueCount = all.filter(
    (card) => card.scheduledNote != null && card.scheduledNote.date < today,
  ).length;
  const visible = followUpOnly ? all.filter(isDue) : all;
  /** 드롭다운 하나. 고르지 않았을 때는 첫 선택지(빈 값)가 칸 이름이다. */
  const filterSelect = (
    key: keyof SalesBoardFilters,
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

  if (listRedirect) return <Navigate to="/sales/accounts?tab=leads" replace />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900">세일즈 보드</h1>
        <span className="text-sm text-gray-500">
          {board && view !== 'revenue' ? `${board.total}건` : ''}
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
          <Button size="sm" variant="secondary" onClick={() => setIsSettingOptions(true)}>
            옵션 설정
          </Button>
          <Button size="sm" onClick={() => setIsAdding(true)}>
            + 리드 추가
          </Button>
        </div>
      </div>

      <NoteBar leads={all} today={today} />

      <div className={cn('mb-3 flex flex-wrap items-center gap-2', view === 'revenue' && 'hidden')}>
        <div className="w-80">
          <SearchBox
            value={filters.keyword}
            onSubmit={(value) => setParam('keyword', value)}
            placeholder="회사명·이름 검색"
          />
        </div>
        {filterSelect('kind', '구분', SALES_LEAD_KIND_OPTIONS, 'w-28')}
        {filterSelect('stageOptionId', '단계', salesOptionChoices(stageOptions ?? []))}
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
      ) : isError ? (
        <Callout tone="error">세일즈 보드를 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : view === 'calendar' ? (
        <CalendarView
          filters={filters}
          cardIds={followUpOnly ? new Set(visible.map((card) => card.id)) : undefined}
          today={today}
          scale={calendarScale}
          onScaleChange={(scale) => setParam('calendar', scale === 'week' ? scale : '')}
          onOpen={open}
        />
      ) : (
        <KanbanView leads={visible} columns={board?.columns} today={today} onOpen={open} />
      )}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog
          salesLeadId={openLeadId}
          onClose={() => setParam('lead', '')}
          onOpenLead={open}
        />
      ) : null}
      {isAdding ? <SalesLeadFormModal onClose={() => setIsAdding(false)} onSaved={open} /> : null}
      {isSettingOptions ? (
        <SalesOptionSettingsModal onClose={() => setIsSettingOptions(false)} />
      ) : null}
    </>
  );
}
