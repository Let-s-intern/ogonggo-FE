import type { CalendarLayer, CalendarNote } from '@/entities/sales-deal/model/calendar';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';

/** 범례의 층 이름과 표시. 메모 점과 같은 모양이다. */
export const LAYER_LEGEND: Record<CalendarLayer, { label: string; markClass: string }> = {
  SCHEDULED: { label: '예정', markClass: 'size-2 rounded-full bg-blue-500' },
  DEAL_CHANGE: { label: '딜 변경', markClass: 'size-2 rounded-full bg-gray-500' },
  RECORD: { label: '기록', markClass: 'size-2 rounded-full border border-gray-400' },
  ADVERTISEMENT: {
    label: '광고 노출(딜마다 색)',
    markClass: 'h-2 w-4 rounded-sm bg-linear-to-r from-emerald-200 via-sky-200 to-amber-200',
  },
};

/** 메모 점. 예정은 파랑(기한 지남은 빨강), 딜 변경은 회색 점, 기록은 회색 테두리다. */
export const noteMarkClass = (note: Pick<CalendarNote, 'type' | 'overdue'>) =>
  note.type === 'SCHEDULED'
    ? note.overdue
      ? 'rounded-full bg-red-500'
      : 'rounded-full bg-blue-500'
    : note.type === 'DEAL_CHANGE'
      ? 'rounded-full bg-gray-500'
      : 'rounded-full border border-gray-400';

/** 메모 글자 색. 지난 예정만 굵은 빨강이고 예정은 진하게, 딜 변경·기록은 흐리게 둔다. */
export const noteTextClass = (note: Pick<CalendarNote, 'type' | 'overdue'>) =>
  note.type !== 'SCHEDULED'
    ? 'text-gray-500'
    : note.overdue
      ? 'font-semibold text-red-700'
      : 'text-gray-800';

/** 메모 한 줄 글. 딜 변경은 내용이 이미 `딜 '이름' …` 으로 시작해 그대로, 나머지는 딜(없으면 리드) 이름을 앞에 붙인다. */
export const noteText = (note: CalendarNote) =>
  note.type === 'DEAL_CHANGE'
    ? note.content
    : `${note.deal ? note.deal.name : salesLeadDisplayName(note.card)} · ${note.content}`;
