import { useState } from 'react';
import { Button, cn } from '@ogonggo/ui';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import type { BoardLead } from '../model/board';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 캘린더 한 칸에 놓는 일정. */
interface CalendarEntry {
  lead: BoardLead;
  kind: 'next' | 'contact';
  label: string;
}

/** 한 칸에 이만큼만 보이고 나머지는 `+N` 으로 접는다. 칸 높이가 들쭉날쭉하면 주가 어긋나 보인다. */
const MAX_PER_DAY = 4;

/**
 * 캘린더 보기(시안 ⑤, 월간). 지금 백엔드로 날짜가 있는 것은 리드마다 둘이다.
 * - 다음 액션일: 파란 점. 오늘 전이면 빨강(기한 지남).
 * - 마지막 컨택일: 회색 취소선(이미 한 일).
 *
 * 컨택 기록 전체·광고 기간 막대는 목록 응답에 없어 그리지 않는다. 기록 전체를 그리려면 백엔드가 기간으로 기록을 주는 경로가
 * 필요하다. 일정을 누르면 그 리드의 상세 모달이 열린다.
 */
export function CalendarView({
  leads,
  today,
  onOpen,
}: {
  leads: BoardLead[];
  today: string;
  onOpen: (salesLeadId: number) => void;
}) {
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [year, monthIndex] = month.split('-').map(Number) as [number, number];

  const byDate = new Map<string, CalendarEntry[]>();
  const add = (date: string | undefined, entry: CalendarEntry) => {
    if (!date) return;
    byDate.set(date, [...(byDate.get(date) ?? []), entry]);
  };
  for (const lead of leads) {
    add(lead.nextScheduledNote?.date, {
      lead,
      kind: 'next',
      label: lead.nextScheduledNote?.content ?? '다음 액션',
    });
    add(lead.lastContactedDate, { lead, kind: 'contact', label: '컨택' });
  }

  const cells = monthCells(year, monthIndex);
  const shiftMonth = (delta: number) => {
    const date = new Date(Date.UTC(year, monthIndex - 1 + delta, 1));
    setMonth(date.toISOString().slice(0, 7));
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <h2 className="text-base font-bold text-gray-900">
          {year}년 {monthIndex}월
        </h2>
        <Button size="sm" variant="ghost" aria-label="지난달" onClick={() => shiftMonth(-1)}>
          ‹
        </Button>
        <Button size="sm" variant="ghost" aria-label="다음달" onClick={() => shiftMonth(1)}>
          ›
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setMonth(today.slice(0, 7))}>
          오늘
        </Button>
        <span className="ml-auto flex items-center gap-3 text-xs text-gray-500">
          <Legend dotClass="bg-blue-500">다음 액션</Legend>
          <Legend dotClass="bg-red-500">기한 지남</Legend>
          <Legend dotClass="bg-gray-300">마지막 컨택</Legend>
        </span>
      </div>

      <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50 text-center text-xs font-semibold text-gray-500">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-2">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map(({ date, inMonth }) => {
          const entries = sortEntries(byDate.get(date) ?? []);
          const hidden = entries.length - MAX_PER_DAY;
          return (
            <div
              key={date}
              className={cn(
                'flex min-h-28 flex-col gap-0.5 border-r border-b border-gray-100 p-1.5 [&:nth-child(7n)]:border-r-0',
                !inMonth && 'bg-gray-50/70',
              )}
            >
              <span
                className={cn(
                  'mb-0.5 self-start px-1.5 text-xs',
                  inMonth ? 'text-gray-700' : 'text-gray-300',
                  date === today && 'rounded-full bg-blue-500 font-bold text-white',
                )}
              >
                {Number(date.slice(8))}
              </span>
              {entries.slice(0, MAX_PER_DAY).map((entry) => (
                <button
                  key={`${entry.kind}-${entry.lead.id}`}
                  type="button"
                  onClick={() => onOpen(entry.lead.id)}
                  title={`${salesLeadDisplayName(entry.lead)} · ${entry.label}`}
                  className={cn(
                    'flex items-center gap-1 truncate rounded px-1 text-left text-[11px] leading-5 hover:bg-gray-100',
                    entry.kind === 'contact' && 'text-gray-400 line-through',
                    entry.kind === 'next' && date < today && 'font-semibold text-red-700',
                    entry.kind === 'next' && date >= today && 'text-gray-800',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      entry.kind === 'contact'
                        ? 'bg-gray-300'
                        : date < today
                          ? 'bg-red-500'
                          : 'bg-blue-500',
                    )}
                  />
                  <span className="truncate">
                    {salesLeadDisplayName(entry.lead)} · {entry.label}
                  </span>
                </button>
              ))}
              {hidden > 0 ? (
                <span className="px-1 text-[11px] text-gray-500">+{hidden}건</span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Legend({ dotClass, children }: { dotClass: string; children: string }) {
  return (
    <span className="flex items-center gap-1">
      <span aria-hidden className={cn('size-2 rounded-full', dotClass)} />
      {children}
    </span>
  );
}

/** 다음 액션을 위에, 지난 컨택을 아래에 둔다. 앞으로 할 일이 먼저 보여야 한다. */
function sortEntries(entries: CalendarEntry[]) {
  return [...entries].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'next' ? -1 : 1));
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
