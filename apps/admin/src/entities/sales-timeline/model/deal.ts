/**
 * 메모에 붙은 딜(PRD `prd-sales-deal-board.md` 5장). BE 스펙에 아직 없는 손 필드라 생성 타입 밖에서 읽는다. 목만 준다
 * (`packages/api/src/mocks/admin/salesTimeline.ts`). 없으면 `null`.
 */
export function noteSalesDealId(note: object): number | null {
  const value = (note as { salesDealId?: number | null }).salesDealId;
  return typeof value === 'number' ? value : null;
}
