import type { AdminSalesOptionRefResponse } from '@ogonggo/api/src/admin';
import { salesOptionChoices, type SalesOption } from '@/entities/sales-option/model/options';

export const withEmpty = (label: string, options: { value: string; label: string }[]) => [
  { value: '', label },
  ...options,
];

/**
 * 옵션 선택지. 행의 지금 값(`{ id, name }`)이 목록에 없으면 그 이름으로 한 칸을 더한다. 쓰는 옵션은 서버가 지우지 못하게
 * 막아 대개는 목록에 있지만, 목록을 아직 못 읽었거나 폼을 연 사이에 지워지면 없다. 없는 값을 네이티브 select 에 주면 첫
 * 칸(선택 안 함)이 보이고, 그대로 저장하면 PUT 이 그 값을 지운다 — 운영자가 고르지 않은 변경이라 막는다.
 * 폼 모달과 상세의 더블클릭 수정이 함께 쓴다.
 */
export function optionChoices(
  options: SalesOption[] | undefined,
  current: AdminSalesOptionRefResponse | undefined,
) {
  const choices = salesOptionChoices(options ?? []);
  if (current && !choices.some((choice) => choice.value === String(current.id))) {
    choices.push({ value: String(current.id), label: current.name });
  }
  return choices;
}
