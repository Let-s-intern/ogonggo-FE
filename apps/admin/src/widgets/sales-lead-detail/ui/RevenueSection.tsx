import { useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Callout } from '@ogonggo/ui';
import {
  useSalesRevenueOptions,
  useSalesRevenues,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import { isRevenueStatus, summarize } from '@/entities/sales-revenue/model/aggregate';
import { optionName } from '@/entities/sales-revenue/model/types';
import { NewRevenueForm } from '@/features/sales-revenue-create';
import { formatCount } from '@/shared/lib/format';

/**
 * 상세의 매출 칸. 이 리드·고객사 행에 붙은 매출 기록(이름, 종류, 상태, 금액, 기간)과 매출 합계를 보이고, 작은 폼으로 매출을
 * 더한다. 칸을 고치는 일은 매출 표에서 한다 — 줄을 누르면 매출 페이지가 새 탭으로 열린다.
 *
 * 매출 페이지와 같은 목록을 읽어 이 행의 것만 고른다. 합계는 묶음이 `매출로 셈` 인 상태만 센다.
 */
export function RevenueSection({ salesLeadId }: { salesLeadId: number }) {
  const { data: revenues = [], isPending, isError } = useSalesRevenues();
  const { options } = useSalesRevenueOptions();
  const [adding, setAdding] = useState(false);
  const rows = revenues.filter((revenue) => revenue.salesLeadId === salesLeadId);
  const summary = summarize(rows, options);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-bold text-gray-900">매출 {rows.length}</h3>
        {summary.revenueCount > 0 ? (
          <span className="text-sm text-gray-500">매출 합계 {formatCount(summary.revenue)}원</span>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={adding}
          onClick={() => setAdding((open) => !open)}
          className="ml-auto"
        >
          + 매출 추가
        </Button>
      </div>
      {adding ? (
        <div className="rounded-md border border-gray-200 p-2">
          <NewRevenueForm salesLeadId={salesLeadId} onClose={() => setAdding(false)} />
        </div>
      ) : null}
      {isError ? (
        <Callout tone="error">매출 기록을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">매출 기록이 없습니다.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
          {rows.map((revenue) => (
            <li key={revenue.id}>
              <Link
                to="/sales/revenue"
                target="_blank"
                className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-gray-50"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold text-gray-900">
                    {revenue.name}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Badge tone={isRevenueStatus(options, revenue.status) ? 'main' : 'neutral'}>
                      {optionName(options.statuses, revenue.status)}
                    </Badge>
                    <span>{optionName(options.kinds, revenue.kind)}</span>
                    {revenue.periodStartDate || revenue.periodEndDate ? (
                      <span>
                        · {revenue.periodStartDate ?? ''} ~ {revenue.periodEndDate ?? ''}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-gray-900">
                  {revenue.amount == null ? '금액 없음' : `${formatCount(revenue.amount)}원`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
