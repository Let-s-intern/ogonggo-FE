import type { AdminSalesOptionRefResponse } from '@ogonggo/api/src/admin';
import type { SalesOption } from '@/entities/sales-option/model/options';
import { salesStageStyle } from '@/entities/sales-option/model/stageStyle';

/**
 * 단계 배지. 글자는 행이 가진 단계 이름이고, 색은 단계 목록에서의 자리로 정한다(`salesStageStyle`). 목록은 부르는 쪽이
 * 한 번 읽어 넘긴다 — 표의 행마다 훅을 부르지 않게 한다.
 */
export function SalesStageBadge({
  stage,
  stages,
}: {
  stage: AdminSalesOptionRefResponse;
  stages: readonly SalesOption[];
}) {
  const style = salesStageStyle(stages, stage.id);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-sm font-medium ${style.badge}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${style.dot}`} />
      {stage.name}
    </span>
  );
}
