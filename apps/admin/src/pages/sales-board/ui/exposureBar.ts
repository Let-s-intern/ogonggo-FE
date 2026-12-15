/**
 * 광고 노출 막대 색. 딜 id 로 고르니 같은 딜은 어느 주·보기(월간·주간·타임라인)에서나 같은 색이고, 나란히 놓인 다른 딜의
 * 막대와 색으로 갈린다(2026-12-15 사용자: 막대만 보고 무엇인지 모른다). 색은 이름표가 아니라 구분용이라 범례에 딜별로 적지 않는다.
 */
const BAR_TONES = [
  'bg-emerald-100 text-emerald-900 hover:bg-emerald-200',
  'bg-sky-100 text-sky-900 hover:bg-sky-200',
  'bg-amber-100 text-amber-900 hover:bg-amber-200',
  'bg-violet-100 text-violet-900 hover:bg-violet-200',
  'bg-rose-100 text-rose-900 hover:bg-rose-200',
  'bg-teal-100 text-teal-900 hover:bg-teal-200',
] as const;

export const exposureBarTone = (dealId: number) => BAR_TONES[dealId % BAR_TONES.length]!;
