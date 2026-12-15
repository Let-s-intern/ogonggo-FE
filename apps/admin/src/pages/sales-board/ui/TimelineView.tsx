import type { ReactNode } from 'react';
import { cn } from '@ogonggo/ui';
import {
  type CalendarNote,
  type DealPeriod,
  type TimelineRow,
  timelineRows,
} from '@/entities/sales-deal/model/calendar';
import { daysBetween } from '@/entities/sales-board/model/board';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { exposureBarTone } from './exposureBar';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 왼쪽 이름 칸 폭과 하루 칸의 최소 폭. 한 달이 넓은 화면에서는 늘어나고 좁으면 옆으로 넘긴다. */
const GRID_COLUMNS = (days: number) => `13rem repeat(${days}, minmax(1.75rem, 1fr))`;

/**
 * 광고 노출 타임라인(PRD `prd-sales-deal-contract-split.md` 5장, 캘린더의 `타임라인`). 가로가 보이는 달의 날짜, 세로 줄이 딜이다.
 * 한 줄에 그 딜에 연결한 계약의 광고 상품마다 노출 기간 막대가 놓이고 막대에 상품 이름을 적는다. 예정 메모는 그 딜 줄의 날짜에
 * 점으로, 딜이 없는 메모(또는 줄이 없는 딜의 메모)는 맨 아래 `리드` 줄에 모인다(계산은 `timelineRows`).
 *
 * 노출 기간이 있는 광고 상품이 없는 딜은 줄이 없다. 옛 딜로 만든 계약은 상품이 없어 보이지 않는다. 막대·딜 이름·딜이 붙은
 * 점을 누르면 그 딜의 딜 보기가, 딜이 없는 점은 리드 상세가 열린다.
 */
export function TimelineView({
  days,
  today,
  periods,
  notes,
  onOpen,
}: {
  /** 보이는 날짜(`YYYY-MM-DD`, 이어진 날들). */
  days: string[];
  today: string;
  periods: DealPeriod[];
  notes: CalendarNote[];
  onOpen: (salesLeadId: number, salesDealId?: number) => void;
}) {
  const { rows, leadNotes } = timelineRows(periods, notes);
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const columns = GRID_COLUMNS(days.length);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-max">
        <div
          className="grid border-b border-gray-100 bg-gray-50 text-center text-[11px] text-gray-500"
          style={{ gridTemplateColumns: columns }}
        >
          <div className="px-3 py-2 text-left text-xs font-semibold">딜</div>
          {days.map((date) => {
            const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
            return (
              <div
                key={date}
                className={cn(
                  'flex flex-col items-center py-1 leading-4',
                  (weekday === 0 || weekday === 6) && 'text-gray-400',
                )}
              >
                <span>{WEEKDAYS[weekday]}</span>
                <span
                  className={cn(
                    'px-1',
                    date === today && 'rounded-full bg-blue-500 font-bold text-white',
                  )}
                >
                  {Number(date.slice(8))}
                </span>
              </div>
            );
          })}
        </div>

        {rows.length === 0 && leadNotes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500">
            이 달에 광고 노출이 있는 딜이 없어요. 노출 기간이 있는 광고 상품을 연결한 딜만 줄이
            생겨요.
          </p>
        ) : null}

        {rows.map((row) => (
          <TimelineLine
            key={row.deal.id}
            columns={columns}
            days={days}
            today={today}
            label={
              <button
                type="button"
                onClick={() => onOpen(row.deal.salesLeadId, row.deal.id)}
                className="flex min-w-0 flex-col text-left hover:underline"
              >
                <span className="truncate text-xs font-semibold text-gray-900">
                  {row.deal.name}
                </span>
                <span className="truncate text-[11px] text-gray-500">
                  {salesLeadDisplayName(row.deal.salesLead)}
                </span>
              </button>
            }
            row={row}
            from={from}
            to={to}
            onOpen={onOpen}
          />
        ))}
        {leadNotes.length > 0 ? (
          <TimelineLine
            columns={columns}
            days={days}
            today={today}
            label={<span className="text-xs font-semibold text-gray-500">리드</span>}
            row={{ lanes: [], notes: leadNotes }}
            from={from}
            to={to}
            onOpen={onOpen}
          />
        ) : null}
      </div>
    </div>
  );
}

/** 타임라인 한 줄. 위에 상품 막대 칸들, 아래에 메모 점 칸이다. 날짜 배경은 모든 칸을 덮는다. */
function TimelineLine({
  columns,
  days,
  today,
  label,
  row,
  from,
  to,
  onOpen,
}: {
  columns: string;
  days: string[];
  today: string;
  label: ReactNode;
  row: Pick<TimelineRow, 'lanes' | 'notes'>;
  from: string;
  to: string;
  onOpen: (salesLeadId: number, salesDealId?: number) => void;
}) {
  const notesByDay = new Map<string, CalendarNote[]>();
  for (const note of row.notes) {
    notesByDay.set(note.date, [...(notesByDay.get(note.date) ?? []), note]);
  }
  const noteRow = row.lanes.length + 1;
  return (
    <div
      className="grid border-b border-gray-100 last:border-b-0"
      style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${noteRow}, auto)` }}
    >
      {days.map((date, index) => {
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        return (
          <div
            key={`bg-${date}`}
            aria-hidden
            style={{ gridColumn: index + 2, gridRow: '1 / -1' }}
            className={cn(
              'border-l border-gray-100',
              (weekday === 0 || weekday === 6) && 'bg-gray-50/70',
              date === today && 'bg-blue-50/60',
            )}
          />
        );
      })}
      <div
        style={{ gridColumn: 1, gridRow: `1 / span ${noteRow}` }}
        className="flex min-w-0 items-center px-3 py-1.5"
      >
        {label}
      </div>
      {row.lanes.map((lane, laneIndex) =>
        lane.map((period) => {
          const start = period.startDate < from ? 0 : daysBetween(from, period.startDate);
          const end = period.endDate > to ? days.length - 1 : daysBetween(from, period.endDate);
          return (
            <button
              key={`${period.deal.id}-${period.index}`}
              type="button"
              onClick={() => onOpen(period.deal.salesLeadId, period.deal.id)}
              title={`${period.productName} · ${period.deal.name} (${period.startDate} ~ ${period.endDate})`}
              style={{ gridColumn: `${start + 2} / ${end + 3}`, gridRow: laneIndex + 1 }}
              className={cn(
                'mx-0.5 mt-1 truncate rounded px-1.5 text-left text-[11px] leading-5',
                exposureBarTone(period.deal.id),
                period.startDate < from && 'ml-0 rounded-l-none',
                period.endDate > to && 'mr-0 rounded-r-none',
              )}
            >
              {period.productName}
            </button>
          );
        }),
      )}
      {days.map((date, index) => {
        const dayNotes = notesByDay.get(date) ?? [];
        return (
          <div
            key={`notes-${date}`}
            style={{ gridColumn: index + 2, gridRow: noteRow }}
            className="flex min-h-5 flex-col items-center gap-0.5 py-1"
          >
            {dayNotes.map((note) => {
              const owner = note.deal ? note.deal.name : salesLeadDisplayName(note.card);
              return (
                <button
                  key={note.id}
                  type="button"
                  data-note-id={note.id}
                  aria-label={`${note.date} ${owner} · ${note.content}`}
                  title={`${note.date} ${owner} · ${note.content}`}
                  onClick={() => onOpen(note.salesLeadId, note.deal?.id)}
                  className="flex size-4 items-center justify-center rounded-full hover:bg-gray-200"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 rounded-full',
                      note.overdue ? 'bg-red-500' : 'bg-blue-500',
                    )}
                  />
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
