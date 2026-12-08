import type { AdminSalesBoardCardResponse } from '@ogonggo/api/src/admin';
import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 보드 카드 하나. 리드·고객사 행 하나다(`kind`). `customFields` 는 목록 표의 사용자 정의 값(JSON)이고 아직 백엔드에 없어
 * 생성 타입에 없다(`entities/sales-table`).
 */
export type BoardLead = AdminSalesBoardCardResponse & { customFields?: CustomFields | null };

/** 다음 액션일이 가까운 순. 날짜가 없으면 맨 아래, 그 안에서는 최근 등록 순이다. */
export function sortByNextAction(rows: BoardLead[]): BoardLead[] {
  return [...rows].sort((a, b) => {
    if (a.scheduledNote && b.scheduledNote) {
      return a.scheduledNote.date.localeCompare(b.scheduledNote.date);
    }
    if (a.scheduledNote) return -1;
    if (b.scheduledNote) return 1;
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
  if (!lead.scheduledNote) return 'none';
  if (lead.scheduledNote.date < today) return 'overdue';
  if (lead.scheduledNote.date === today) return 'today';
  return 'later';
}

/**
 * 분기 필터 선택지. 이번 분기부터 `count` 개를 거꾸로 준다. 값은 서버가 받는 `2026-Q4` 모양이고 라벨은 `2026년 4분기` 다.
 * 보드는 진행 중인 영업을 보는 화면이라 먼 과거 분기는 두지 않는다.
 */
export function recentQuarters(today: string, count = 5): { value: string; label: string }[] {
  const year = Number(today.slice(0, 4));
  const quarter = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1;
  return Array.from({ length: count }, (_, index) => {
    const total = year * 4 + (quarter - 1) - index;
    const y = Math.floor(total / 4);
    const q = (total % 4) + 1;
    return { value: `${y}-Q${q}`, label: `${y}년 ${q}분기` };
  });
}
