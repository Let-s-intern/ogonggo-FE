import { useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Callout } from '@ogonggo/ui';
import { useSalesDealOptions, useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import { summarize } from '@/entities/sales-deal/model/aggregate';
import { statusName } from '@/entities/sales-deal/model/types';
import { NewDealForm } from '@/features/sales-deal-create';
import { formatCount } from '@/shared/lib/format';

/**
 * 상세의 딜 칸(PRD `prd-sales-deal.md` 3장). 이 리드·고객사 행에 붙은 딜(이름, 상태, 금액, 결제 완료)과 매출·미결제 합계를 보이고,
 * 작은 폼으로 이 행에 딜을 더한다. 칸을 고치는 일은 세일즈 보드의 `매출` 탭에서 한다 — 줄을 누르면 그 탭이 새 탭으로 열린다.
 *
 * 매출 탭과 같은 목록을 읽어 이 행의 것만 고른다. 매출은 결제 완료 딜, 미결제는 결제 완료가 아니고 미결제에서 빼는 상태도 아닌
 * 딜의 합이다.
 */
export function DealSection({ lead }: { lead: { id: number } }) {
  const { data: deals = [], isPending, isError } = useSalesDeals();
  const { options } = useSalesDealOptions();
  const [adding, setAdding] = useState(false);
  const rows = deals.filter((deal) => deal.salesLeadId === lead.id);
  const summary = summarize(rows, options);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-bold text-gray-900">딜 {rows.length}</h3>
        {rows.length > 0 ? (
          <span className="text-sm text-gray-500">
            매출 {formatCount(summary.revenue)}원 · 미결제 {formatCount(summary.unpaid)}원
          </span>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={adding}
          onClick={() => setAdding((open) => !open)}
          className="ml-auto"
        >
          + 딜 추가
        </Button>
      </div>
      {adding ? (
        <div className="rounded-md border border-gray-200 p-2">
          <NewDealForm salesLeadId={lead.id} onClose={() => setAdding(false)} />
        </div>
      ) : null}
      {isError ? (
        <Callout tone="error">딜을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">딜이 없습니다.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
          {rows.map((deal) => (
            <li key={deal.id}>
              <Link
                to="/sales/board?view=revenue"
                target="_blank"
                className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-gray-50"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold text-gray-900">{deal.name}</span>
                  <span className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Badge tone="neutral">{statusName(options, deal.statusId)}</Badge>
                    {deal.periodStartDate || deal.periodEndDate ? (
                      <span>
                        {deal.periodStartDate ?? ''} ~ {deal.periodEndDate ?? ''}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-sm text-gray-900">
                    {deal.payment.amount == null
                      ? '금액 없음'
                      : `${formatCount(deal.payment.amount)}원`}
                  </span>
                  <span
                    className={
                      deal.payment.paid ? 'text-xs text-blue-600' : 'text-xs text-gray-400'
                    }
                  >
                    {deal.payment.paid ? '결제 완료' : '결제 전'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
