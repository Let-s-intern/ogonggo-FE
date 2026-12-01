import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout, cn } from '@ogonggo/ui';
import { useAllSalesLeads } from '@/entities/sales-lead/api/useSalesLeads';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { SearchBox } from '@/widgets/list-toolbar';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { CalendarView } from './CalendarView';
import { KanbanView } from './KanbanView';
import { ListView } from './ListView';
import { NoteBar } from './NoteBar';

const VIEWS = [
  { value: 'list', label: '목록' },
  { value: 'kanban', label: '칸반' },
  { value: 'calendar', label: '캘린더' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/**
 * 비즈니스 > 세일즈 > 세일즈 보드(시안 v13 ①⑤). 같은 리드를 목록·칸반·캘린더로 본다. 세 보기가 검색과 `팔로업만` 을
 * 함께 쓴다. 보기와 검색어·열린 리드는 주소(`?view=`·`?keyword=`·`?lead=`)에 둬서 새로고침해도 남는다. 기본 보기는 칸반이다.
 *
 * 카드·행·일정을 누르면 리드 목록과 같은 상세 모달(⑦)이 뜬다. 맨 위 입력줄(②③④)은 메모를 AI 로 정리해 기록·단계·다음 액션을 한 번에
 * 저장한다(`NoteBar`).
 */
export function SalesBoardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = searchParams.get('keyword') ?? '';
  const view: View = VIEWS.some((item) => item.value === searchParams.get('view'))
    ? (searchParams.get('view') as View)
    : 'kanban';
  const openLeadId = Number(searchParams.get('lead'));
  const [isAdding, setIsAdding] = useState(false);
  const [followUpOnly, setFollowUpOnly] = useState(false);

  const { data: leads, isPending, isError } = useAllSalesLeads(keyword);
  const today = todayInSeoul();

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };
  const open = (salesLeadId: number) => setParam('lead', String(salesLeadId));

  const all = leads ?? [];
  const dueCount = all.filter((lead) => lead.nextActionDate && lead.nextActionDate <= today).length;
  const visible = followUpOnly
    ? all.filter((lead) => lead.nextActionDate && lead.nextActionDate <= today)
    : all;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900">세일즈 보드</h1>
        <span className="text-sm text-gray-500">{leads ? `${all.length}건` : ''}</span>
        <div className="ml-auto flex items-center gap-2">
          <div role="tablist" aria-label="보기" className="flex rounded-lg bg-gray-100 p-[3px]">
            {VIEWS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={view === item.value}
                onClick={() => setParam('view', item.value === 'kanban' ? '' : item.value)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-[13px] transition-colors',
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

      <NoteBar leads={all} today={today} />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="w-80">
          <SearchBox
            value={keyword}
            onSubmit={(value) => setParam('keyword', value)}
            placeholder="회사명·이름·연락처 검색"
          />
        </div>
        <button
          type="button"
          aria-pressed={followUpOnly}
          onClick={() => setFollowUpOnly((value) => !value)}
          className={cn(
            'h-11 rounded-md border px-3 text-sm transition-colors',
            followUpOnly
              ? 'border-orange-300 bg-orange-50 font-semibold text-orange-800'
              : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400',
          )}
        >
          팔로업만 {dueCount > 0 ? dueCount : ''}
        </button>
      </div>

      {dueCount > 0 && !followUpOnly ? (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800">
          ⏰ 오늘 팔로업할 리드 <b>{dueCount}명</b> — 다음 액션일이 지났거나 오늘입니다.
        </p>
      ) : null}

      {isError ? (
        <Callout tone="error">리드를 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : view === 'list' ? (
        <ListView leads={visible} today={today} onOpen={open} />
      ) : view === 'calendar' ? (
        <CalendarView leads={visible} today={today} onOpen={open} />
      ) : (
        <KanbanView leads={visible} today={today} onOpen={open} />
      )}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog salesLeadId={openLeadId} onClose={() => setParam('lead', '')} />
      ) : null}
      {isAdding ? <SalesLeadFormModal onClose={() => setIsAdding(false)} onSaved={open} /> : null}
    </>
  );
}
