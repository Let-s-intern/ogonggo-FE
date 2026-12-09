/**
 * 메모에 붙은 딜(PRD `prd-sales-deal-board.md` 5장). BE 스펙에 아직 없는 손 필드라 생성 타입 밖에서 읽는다. 목만 준다
 * (`packages/api/src/mocks/admin/salesTimeline.ts`). 없으면 `null`.
 */
export function noteSalesDealId(note: object): number | null {
  const value = (note as { salesDealId?: number | null }).salesDealId;
  return typeof value === 'number' ? value : null;
}

/** 메모에 붙은 딜의 이름(붙일 때, 딜 변경 메모는 남길 때의 이름). 딜을 지운 뒤에도 남는다. 손 필드라 넓혀 읽는다. */
export function noteSalesDealName(note: object): string | null {
  const value = (note as { salesDealName?: string | null }).salesDealName;
  return typeof value === 'string' && value ? value : null;
}
