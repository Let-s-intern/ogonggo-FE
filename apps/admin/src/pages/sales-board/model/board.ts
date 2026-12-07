import type { AdminSalesLeadSummaryResponse } from '@ogonggo/api/src/admin';

export type BoardLead = AdminSalesLeadSummaryResponse;

/** 다음 액션일이 가까운 순. 날짜가 없으면 맨 아래, 그 안에서는 최근 등록 순이다. */
export function sortByNextAction(rows: BoardLead[]): BoardLead[] {
  return [...rows].sort((a, b) => {
    if (a.nextScheduledNote?.date && b.nextScheduledNote?.date) {
      return a.nextScheduledNote?.date.localeCompare(b.nextScheduledNote?.date);
    }
    if (a.nextScheduledNote?.date) return -1;
    if (b.nextScheduledNote?.date) return 1;
    return b.id - a.id;
  });
}

/** `YYYY-MM-DD` → `MM.DD`. 같은 해 안에서 보는 보드라 해는 뺀다. */
export const shortDate = (iso: string) => iso.slice(5).replace('-', '.');

/** 두 날짜(`YYYY-MM-DD`) 사이 날 수. `to` 가 늦으면 양수다. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 다음 액션 상태. 기한이 지났는지, 오늘인지, 앞으로인지. */
export function nextActionState(
  lead: BoardLead,
  today: string,
): 'overdue' | 'today' | 'later' | 'none' {
  if (!lead.nextScheduledNote?.date) return lead.nextScheduledNote?.content ? 'later' : 'none';
  if (lead.nextScheduledNote?.date < today) return 'overdue';
  if (lead.nextScheduledNote?.date === today) return 'today';
  return 'later';
}
