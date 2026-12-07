import type { SalesOption } from '@/entities/sales-option/model/options';

/** 단계 한 칸의 색. 배지(`badge`, `dot`), 세일즈 보드 칸 머리 줄(`bar`), 칸 바탕(`column`)이 같은 색을 쓴다. */
export interface SalesStageStyle {
  badge: string;
  dot: string;
  bar: string;
  column: string;
}

/** 시작 전과 목록에 없는 단계의 색. */
const GRAY_STAGE_STYLE: SalesStageStyle = {
  badge: 'bg-gray-100 text-gray-700',
  dot: 'bg-gray-400',
  bar: 'bg-gray-300',
  column: 'bg-gray-50',
};

/**
 * 시작 전 다음 단계부터 순서대로 쓰는 색. 단계는 운영자가 더하고 바꾸므로 단계마다 색을 정해 둘 수 없다. 클래스는 모두
 * 글자 그대로 적는다 — Tailwind 는 소스에 통째로 적힌 클래스만 만든다.
 */
const STAGE_PALETTE: readonly SalesStageStyle[] = [
  {
    badge: 'bg-sky-50 text-sky-700',
    dot: 'bg-sky-500',
    bar: 'bg-sky-400',
    column: 'bg-sky-50/40',
  },
  {
    badge: 'bg-violet-50 text-violet-700',
    dot: 'bg-violet-500',
    bar: 'bg-violet-400',
    column: 'bg-violet-50/40',
  },
  {
    badge: 'bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-400',
    column: 'bg-emerald-50/40',
  },
  {
    badge: 'bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
    bar: 'bg-amber-400',
    column: 'bg-amber-50/40',
  },
  {
    badge: 'bg-teal-50 text-teal-700',
    dot: 'bg-teal-500',
    bar: 'bg-teal-400',
    column: 'bg-teal-50/40',
  },
  {
    badge: 'bg-indigo-50 text-indigo-700',
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-400',
    column: 'bg-indigo-50/40',
  },
  {
    badge: 'bg-rose-50 text-rose-700',
    dot: 'bg-rose-500',
    bar: 'bg-rose-400',
    column: 'bg-rose-50/40',
  },
];

/**
 * 단계 색은 서버 순서의 자리로 정한다. 고정 첫 단계(시작 전)는 회색이고, 나머지 단계는 순서대로 팔레트 색을 받는다.
 * 단계가 팔레트보다 많으면 처음 색부터 다시 쓴다. 목록에 없는 id(지운 단계, 아직 못 읽은 목록)는 회색이다.
 *
 * `stages` 는 단계 옵션을 서버 순서대로 담은 목록이다(`useSalesOptions('STAGE')`).
 */
export function salesStageStyle(
  stages: readonly SalesOption[],
  stageId: number | null | undefined,
): SalesStageStyle {
  const position = stages
    .filter((stage) => !stage.fixedFirst)
    .findIndex((stage) => stage.id === stageId);
  return position === -1 ? GRAY_STAGE_STYLE : STAGE_PALETTE[position % STAGE_PALETTE.length]!;
}
