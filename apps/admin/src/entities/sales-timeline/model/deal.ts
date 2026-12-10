/**
 * 메모에 붙은 딜(PRD `prd-sales-deal-board.md` 5장, 백엔드 LC-3721). 타임라인 메모·보드 카드의 최근 상황·다음 예정·캘린더 메모가
 * 같은 칸(`salesDealId`, `salesDealName`)을 준다. 서버는 없으면 `null` 을 주고 생성 타입은 `undefined` 로 적어, 둘을 `null` 로
 * 모은다.
 */
export type NoteDealFields = { salesDealId?: number | null; salesDealName?: string | null };

/** 메모에 붙은 딜 id. 없으면 `null`. 딜을 지워도 남는다. */
export function noteSalesDealId(note: NoteDealFields): number | null {
  return note.salesDealId ?? null;
}

/** 메모에 붙은 딜의 이름(붙일 때, 딜 변경 메모는 남길 때의 이름). 딜을 지운 뒤에도 남는다. */
export function noteSalesDealName(note: NoteDealFields): string | null {
  return note.salesDealName || null;
}
