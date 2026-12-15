import { useState } from 'react';
import { Button, Callout, cn } from '@ogonggo/ui';
import {
  type SalesBoardFilters,
  useSalesBoardCalendar,
} from '@/entities/sales-board/api/useSalesBoard';
import { useSalesDealTableEditor } from '@/entities/sales-deal/api/useSalesDeals';
import {
  CALENDAR_LAYERS,
  type CalendarLayer,
  type CalendarNote,
  type DealPeriod,
  calendarNotes,
  dealPeriods,
  parseCalendarSettings,
} from '@/entities/sales-deal/model/calendar';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { SegmentedToggle } from '@/shared/ui/SegmentedToggle';
import { daysBetween } from '@/entities/sales-board/model/board';
import { LAYER_LEGEND, noteMarkClass, noteText, noteTextClass } from './calendarNoteMark';
import { exposureBarTone } from './exposureBar';
import { TimelineView } from './TimelineView';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export const CALENDAR_SCALES = [
  { value: 'month', label: '월간' },
  { value: 'week', label: '주간' },
  { value: 'timeline', label: '타임라인' },
] as const;
export type CalendarScale = (typeof CALENDAR_SCALES)[number]['value'];

/**
 * 월간에서 한 칸에 이만큼만 보이고 나머지는 `+N` 으로 접는다. 칸 높이가 들쭉날쭉하면 주가 어긋나 보인다. 주간은 한 줄뿐이라
 * 어긋날 것이 없어 접지 않는다.
 */
const MAX_PER_DAY = 4;

/** 캘린더 API 에는 필터를 걸지 않는다. 딜이 붙은 메모는 딜 필터로, 아닌 메모는 리드 필터로 화면이 거른다. */
const NO_FILTERS: SalesBoardFilters = {
  kind: '',
  stageOptionId: '',
  sourceOptionId: '',
  categoryOptionId: '',
  managerUserId: '',
  quarter: '',
  keyword: '',
};

/** 한 주 안에 놓은 딜 기간 막대. `start`·`end` 는 그 주 안의 요일 칸(0~6)이다. */
interface Bar {
  period: DealPeriod;
  lane: number;
  start: number;
  end: number;
}

/**
 * 캘린더 보기(시안 ⑤, 월간·주간, 딜 중심 PRD `prd-sales-deal-board.md` 5장). 월간은 보이는 달의 칸(앞뒤 달 날짜 포함), 주간은
 * 일요일부터 7일이다. 주간은 한 주를 높은 한 줄로 그리고 메모를 접지 않으며 긴 글도 줄을 바꿔 다 보인다. 막대 규칙은 둘이 같다.
 * - 광고 노출: 보드 필터를 건 딜(`deals`)에 연결한 계약의 상품마다 노출 기간을 날짜 칸을 가로지르는 막대로 그리고 막대에
 *   회사명(굵게)과 상품 이름을 적는다(계산은 `dealPeriods`). 색은 딜마다 다르다(`exposureBarTone`). 막대는
 *   접지 않는다 — 접은 `+N` 은 누를 수 없어 가려진 딜을 열 길이 없다. 막대가 많은 주는 그만큼 높아진다.
 * - 메모: 예정은 파란 점(날짜가 지났으면 빨강), 딜 변경은 회색 점, 기록은 회색 테두리 점이다. 딜이 붙은 메모는 딜 이름으로,
 *   아니면 리드 이름으로 보인다. 메모는 보이는 칸 기간으로 보드 캘린더 API 에서 받고 화면이 거른다(`calendarNotes`). 리드 단계
 *   변경 메모는 그리지 않는다.
 * - 범례가 켜고 끄는 버튼이다. 예정·딜 변경·기록·광고 노출 중 무엇을 보일지 딜 표 문서의 `view.calendar` 에 팀 공용으로 저장하고,
 *   저장한 것이 없으면 기록만 숨긴다(2026-12-15 사용자).
 *
 * 막대나 딜이 붙은 메모를 누르면 그 딜의 딜 보기(`onOpen` 에 딜 id)가, 딜이 없는 메모는 리드 상세가 열린다.
 *
 * `타임라인`(`?calendar=timeline`, PRD `prd-sales-deal-contract-split.md` 5장)은 보이는 달을 가로 날짜로 펴고 광고 노출이 있는
 * 딜마다 한 줄을 그린다(`TimelineView`). 달 넘기기와 `오늘` 은 월간과 같다.
 */
export function CalendarView({
  deals,
  allDeals,
  showLead,
  today,
  scale,
  onScaleChange,
  onOpen,
}: {
  /** 보드 필터(`오늘 팔로업` 포함)를 건 딜. 막대와 딜이 붙은 메모를 이것으로 거른다. */
  deals: SalesDeal[];
  /** 모든 딜. 메모에 붙은 딜을 찾는다. */
  allDeals: SalesDeal[];
  /** 딜이 없는 메모를 보일 리드인지. */
  showLead: (salesLeadId: number) => boolean;
  today: string;
  scale: CalendarScale;
  onScaleChange: (scale: CalendarScale) => void;
  onOpen: (salesLeadId: number, salesDealId?: number) => void;
}) {
  // 보는 기간을 정하는 날짜 하나. 월간은 이 날짜가 든 달, 주간은 이 날짜가 든 주(일요일 시작)를 그린다.
  const [anchor, setAnchor] = useState(today);
  const isWeek = scale === 'week';
  const isTimeline = scale === 'timeline';
  const [year, monthIndex] = anchor.slice(0, 7).split('-').map(Number) as [number, number];
  const cells = isWeek
    ? weekCells(anchor)
    : isTimeline
      ? monthCells(year, monthIndex).filter((cell) => cell.inMonth)
      : monthCells(year, monthIndex);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) =>
    cells.slice(index * 7, index * 7 + 7),
  );

  const from = cells[0]!.date;
  const to = cells[cells.length - 1]!.date;
  const { data, isPending, isError, error } = useSalesBoardCalendar({ ...NO_FILTERS, from, to });
  // 무엇을 보일지는 팀 공용 설정이다. 딜 표 문서의 뷰(`view.calendar`)에 칸 숨김처럼 저장한다.
  const [saveError, setSaveError] = useState<unknown>(null);
  const editor = useSalesDealTableEditor(setSaveError);
  const { hidden } = parseCalendarSettings(editor.table.view.calendar);
  const toggleLayer = (layer: CalendarLayer) => {
    setSaveError(null);
    const next = hidden.includes(layer)
      ? hidden.filter((item) => item !== layer)
      : [...hidden, layer];
    editor.saveView({ ...editor.table.view, calendar: { hidden: next } });
  };
  const periods = hidden.includes('ADVERTISEMENT') ? [] : dealPeriods(deals, from, to);

  const notesByDate = new Map<string, CalendarNote[]>();
  const notes = calendarNotes(data?.notes ?? [], allDeals, deals, showLead, hidden);
  for (const note of notes) {
    notesByDate.set(note.date, [...(notesByDate.get(note.date) ?? []), note]);
  }

  const shift = (delta: number) => {
    if (isWeek) {
      setAnchor(addDays(cells[0]!.date, delta * 7));
      return;
    }
    const date = new Date(Date.UTC(year, monthIndex - 1 + delta, 1));
    setAnchor(date.toISOString().slice(0, 10));
  };
  // 월간·타임라인 → 주간: 보던 달에 오늘이 있으면 오늘이 든 주, 없으면 그 달 첫 주. 주간 → 월간·타임라인: 보던 주의 첫날이 든
  // 달. 월간과 타임라인 사이는 같은 달이다.
  const changeScale = (next: CalendarScale) => {
    if (next === scale) return;
    if (next === 'week') {
      const month = anchor.slice(0, 7);
      setAnchor(today.startsWith(month) ? today : `${month}-01`);
    } else if (isWeek) {
      setAnchor(cells[0]!.date);
    }
    onScaleChange(next);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <h2 className="text-base font-bold text-gray-900">
          {isWeek ? weekTitle(cells[0]!.date, cells[6]!.date) : `${year}년 ${monthIndex}월`}
        </h2>
        <Button
          size="sm"
          variant="ghost"
          aria-label={isWeek ? '지난주' : '지난달'}
          onClick={() => shift(-1)}
        >
          ‹
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={isWeek ? '다음주' : '다음달'}
          onClick={() => shift(1)}
        >
          ›
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setAnchor(today)}>
          오늘
        </Button>
        <SegmentedToggle
          label="캘린더 기간"
          options={CALENDAR_SCALES}
          value={scale}
          onChange={changeScale}
        />
        {isPending ? <span className="text-xs text-gray-400">불러오는 중</span> : null}
        <span
          role="group"
          aria-label="캘린더에 보일 것"
          className="ml-auto flex flex-wrap items-center gap-1 text-xs"
        >
          {CALENDAR_LAYERS.map((layer) => {
            const shown = !hidden.includes(layer);
            return (
              <button
                key={layer}
                type="button"
                aria-pressed={shown}
                title={shown ? '누르면 숨깁니다' : '누르면 보입니다'}
                onClick={() => toggleLayer(layer)}
                className={cn(
                  'flex items-center gap-1 rounded-full border px-2 py-0.5 transition-colors',
                  shown
                    ? 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    : 'border-dashed border-gray-200 text-gray-400 line-through hover:bg-gray-50',
                )}
              >
                <span
                  aria-hidden
                  className={cn(LAYER_LEGEND[layer].markClass, !shown && 'opacity-40')}
                />
                {LAYER_LEGEND[layer].label}
              </button>
            );
          })}
          {hidden.includes('SCHEDULED') ? null : (
            <span className="ml-1 flex items-center gap-1 text-gray-500">
              <span aria-hidden className="size-2 rounded-full bg-red-500" />
              기한 지남
            </span>
          )}
        </span>
      </div>

      {saveError ? (
        <div className="border-b border-gray-100 p-3">
          <Callout tone="error">
            {serverErrorMessage(saveError) ?? '보기 설정을 저장하지 못했습니다.'}
          </Callout>
        </div>
      ) : null}

      {isError ? (
        <div className="border-b border-gray-100 p-3">
          <Callout tone="error">
            {serverErrorMessage(error) ?? '캘린더를 불러오지 못했습니다.'}
          </Callout>
        </div>
      ) : null}

      {isTimeline ? (
        <TimelineView
          days={cells.map((cell) => cell.date)}
          today={today}
          periods={periods}
          notes={notes}
          onOpen={onOpen}
        />
      ) : (
        <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50 text-center text-xs font-semibold text-gray-500">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>
      )}

      {(isTimeline ? [] : weeks).map((week) => {
        const bars = weekBars(periods, week[0]!.date, week[6]!.date);
        const laneCount = Math.max(0, ...bars.map((bar) => bar.lane + 1));
        return (
          <div
            key={week[0]!.date}
            // 첫 줄은 날짜, 그다음 줄들은 딜 기간 막대, 마지막 줄은 그날의 메모다. 칸 배경은 모든 줄을 덮는다.
            className={cn(
              'grid grid-cols-7 border-b border-gray-100 last:border-b-0',
              isWeek ? 'min-h-96' : 'min-h-28',
            )}
            style={{ gridTemplateRows: `auto repeat(${laneCount}, auto) 1fr` }}
          >
            {week.map(({ date, inMonth }, column) => (
              <div
                key={`cell-${date}`}
                aria-hidden
                style={{ gridColumn: column + 1, gridRow: '1 / -1' }}
                className={cn(
                  column < 6 && 'border-r border-gray-100',
                  !inMonth && 'bg-gray-50/70',
                )}
              />
            ))}
            {week.map(({ date, inMonth }, column) => (
              <span
                key={`day-${date}`}
                style={{ gridColumn: column + 1, gridRow: 1 }}
                className={cn(
                  'mx-1.5 mt-1.5 mb-0.5 self-start justify-self-start px-1.5 text-xs',
                  inMonth ? 'text-gray-700' : 'text-gray-300',
                  date === today && 'rounded-full bg-blue-500 font-bold text-white',
                )}
              >
                {Number(date.slice(8))}
              </span>
            ))}
            {bars.map((bar) => {
              const { period } = bar;
              const { deal } = period;
              return (
                <button
                  key={`bar-${deal.id}-${period.index}`}
                  type="button"
                  onClick={() => onOpen(deal.salesLeadId, deal.id)}
                  title={`${deal.salesLead.companyName} · ${period.productName} · 딜 ${deal.name} (${period.startDate} ~ ${period.endDate})`}
                  style={{
                    gridColumn: `${bar.start + 1} / ${bar.end + 2}`,
                    gridRow: bar.lane + 2,
                  }}
                  className={cn(
                    'mx-1 mt-0.5 truncate rounded px-1.5 text-left text-[11px] leading-4',
                    exposureBarTone(deal.id),
                    // 앞 주에서 이어지거나 다음 주로 넘어가는 막대는 그 쪽 끝을 둥글리지 않는다.
                    period.startDate < week[0]!.date && 'ml-0 rounded-l-none',
                    period.endDate > week[6]!.date && 'mr-0 rounded-r-none',
                  )}
                >
                  <span className="font-semibold">{deal.salesLead.companyName}</span>{' '}
                  {period.productName}
                </button>
              );
            })}
            {week.map(({ date }, column) => {
              const notes = notesByDate.get(date) ?? [];
              const hidden = isWeek ? 0 : notes.length - MAX_PER_DAY;
              return (
                <div
                  key={`notes-${date}`}
                  style={{ gridColumn: column + 1, gridRow: laneCount + 2 }}
                  className="flex min-w-0 flex-col gap-0.5 p-1.5 pt-0.5"
                >
                  {(isWeek ? notes : notes.slice(0, MAX_PER_DAY)).map((note) => {
                    const text = noteText(note);
                    return (
                      <button
                        key={note.id}
                        type="button"
                        data-note-id={note.id}
                        onClick={() => onOpen(note.salesLeadId, note.deal?.id)}
                        title={note.deal ? `${salesLeadDisplayName(note.card)} · ${text}` : text}
                        className={cn(
                          'flex gap-1 rounded px-1 text-left text-[11px] leading-5 hover:bg-gray-100',
                          isWeek ? 'items-start' : 'items-center truncate',
                          noteTextClass(note),
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'size-1.5 shrink-0',
                            isWeek && 'mt-[7px]',
                            noteMarkClass(note),
                          )}
                        />
                        <span className={isWeek ? 'min-w-0 break-words' : 'truncate'}>{text}</span>
                      </button>
                    );
                  })}
                  {hidden > 0 ? (
                    <span className="px-1 text-[11px] text-gray-500">+{hidden}건</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/**
 * 한 주(`weekStart`~`weekEnd`)와 겹치는 딜 기간을 막대로 놓는다. 이른 시작부터 차례로, 겹치지 않는 가장 위 줄에 둔다.
 * 줄은 주마다 새로 정해서 같은 막대가 주가 바뀌면 다른 줄에 올 수 있다.
 */
function weekBars(periods: DealPeriod[], weekStart: string, weekEnd: string): Bar[] {
  const laneEnds: number[] = [];
  return periods
    .filter((period) => period.startDate <= weekEnd && period.endDate >= weekStart)
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) || a.deal.id - b.deal.id || a.index - b.index,
    )
    .map((period) => {
      const start = period.startDate < weekStart ? 0 : daysBetween(weekStart, period.startDate);
      const end = period.endDate > weekEnd ? 6 : daysBetween(weekStart, period.endDate);
      let lane = laneEnds.findIndex((laneEnd) => laneEnd < start);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = end;
      return { period, lane, start, end };
    });
}

/** `YYYY-MM-DD` 에서 `days` 일 뒤(음수는 앞). */
function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** 그 날짜가 든 주(일요일 시작)의 7칸. 주간은 달을 가르지 않아 모두 `inMonth` 로 둔다(흐리게 그리지 않는다). */
function weekCells(date: string): { date: string; inMonth: boolean }[] {
  const start = addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());
  return Array.from({ length: 7 }, (_, index) => ({ date: addDays(start, index), inMonth: true }));
}

/** 주간 제목. `2026년 12월 6일 – 12일`, 달이 넘어가면 `2026년 12월 27일 – 1월 2일`. */
function weekTitle(start: string, end: string): string {
  const [year, startMonth, startDay] = start.split('-').map(Number) as [number, number, number];
  const [, endMonth, endDay] = end.split('-').map(Number) as [number, number, number];
  const endText = endMonth === startMonth ? `${endDay}일` : `${endMonth}월 ${endDay}일`;
  return `${year}년 ${startMonth}월 ${startDay}일 – ${endText}`;
}

/** 그 달을 덮는 주 단위 칸(일요일 시작). 앞뒤 달 날짜도 채워 6주 이하로 만든다. */
function monthCells(year: number, month: number): { date: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  const last = new Date(Date.UTC(year, month, 0));
  const end = new Date(last);
  end.setUTCDate(last.getUTCDate() + (6 - last.getUTCDay()));
  const cells: { date: string; inMonth: boolean }[] = [];
  for (const day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    cells.push({ date: day.toISOString().slice(0, 10), inMonth: day.getUTCMonth() === month - 1 });
  }
  return cells;
}
