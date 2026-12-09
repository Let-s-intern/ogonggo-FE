import { useState } from 'react';
import { Select, cn } from '@ogonggo/ui';
import {
  REVENUE_PERIOD_OPTIONS,
  type RevenueBucket,
  type RevenuePeriod,
  inPeriod,
  monthlyTotals,
  summarize,
  totalsByCompany,
  totalsByKind,
  totalsByOption,
} from '@/entities/sales-revenue/model/aggregate';
import type { SalesRevenue } from '@/entities/sales-revenue/model/types';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { formatCount } from '@/shared/lib/format';
import { CountTile } from '@/shared/ui/CountTile';

const won = (amount: number) => `${formatCount(amount)}원`;

/** 처음 나눠 볼 속성. `유형` 이 있으면 그것, 없으면 첫 선택 속성이다. */
const DEFAULT_BREAKDOWN = '유형';

/**
 * 매출 대시보드. 옛 세일즈 대시보드의 월별 매출 막대를 옮기고 요약·종류별·속성별·회사별 합계를 더했다. 차트 라이브러리 없이
 * div 막대로 그린다.
 *
 * 숫자는 아래 표의 필터 결과(`rows`)에 이 위의 기간을 더 건 것이다. 노션처럼 표에 필터를 걸면 대시보드도 바뀐다. 합계는 매출
 * 상태(사업 진행 중·광고 완료·보고 완료·완료)만 세고, 진행 중 금액은 시작 전·논의 진행 중의 합이다(`entities/sales-revenue`).
 */
export function RevenueDashboard({
  rows,
  filtered,
  properties,
  today,
}: {
  rows: SalesRevenue[];
  /** 표에 필터가 걸려 있는지. 걸려 있으면 그 사실을 적는다. */
  filtered: boolean;
  properties: SalesTableProperty[];
  today: string;
}) {
  const [period, setPeriod] = useState<RevenuePeriod>('year');
  const choices = properties.filter(
    (property) => property.type === 'SELECT' || property.type === 'MULTI_SELECT',
  );
  const [breakdownId, setBreakdownId] = useState<string | null>(null);
  const breakdown =
    choices.find((property) => property.id === breakdownId) ??
    choices.find((property) => property.name === DEFAULT_BREAKDOWN) ??
    choices[0];

  const scoped = inPeriod(rows, period, today);
  const summary = summarize(scoped);
  const monthly = monthlyTotals(scoped);

  return (
    <section className="mb-6 flex flex-col gap-4 rounded-lg border border-gray-200 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-gray-900">매출 대시보드</h2>
        <span className="text-xs text-gray-400">
          {filtered ? '아래 표의 필터를 따름 · ' : ''}기간 시작일 기준
        </span>
        <div
          role="tablist"
          aria-label="기간"
          className="ml-auto flex h-8 rounded-lg bg-gray-100 p-[3px]"
        >
          {REVENUE_PERIOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={cn(
                'h-full rounded-md px-3 text-[13px] transition-colors',
                period === option.value
                  ? 'bg-white font-bold text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <CountTile label={`매출 합계 · ${summary.revenueCount}건`} value={won(summary.revenue)} />
        <CountTile
          label={`진행 중 금액(시작 전·논의 진행 중) · ${summary.pendingCount}건`}
          value={won(summary.pending)}
        />
        <CountTile label="건수(모든 상태)" value={`${formatCount(summary.count)}건`} />
      </div>

      <MonthlyBars buckets={monthly} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-2">
          <h3 className="flex h-8 items-center text-sm font-bold text-gray-900">종류별 매출</h3>
          <HorizontalBars buckets={totalsByKind(scoped)} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex h-8 items-center gap-2">
            <h3 className="text-sm font-bold text-gray-900">속성별 매출</h3>
            {choices.length > 0 && breakdown ? (
              <Select
                aria-label="나눠 볼 속성"
                options={choices.map((property) => ({ value: property.id, label: property.name }))}
                value={breakdown.id}
                onChange={(event) => setBreakdownId(event.target.value)}
                className="ml-auto h-8 w-40 px-2 text-[13px]"
              />
            ) : null}
          </div>
          {breakdown ? (
            <HorizontalBars buckets={totalsByOption(scoped, breakdown)} />
          ) : (
            <p className="text-sm text-gray-400">
              표에 선택·다중 선택 속성을 더하면 그 선택지별로 나눠 봐요.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="flex h-8 items-center text-sm font-bold text-gray-900">
            회사별 매출 상위 10
          </h3>
          <HorizontalBars buckets={totalsByCompany(scoped)} />
        </div>
      </div>
    </section>
  );
}

/** 월별 매출 세로 막대(옛 대시보드와 같은 모양). 막대 위는 만원 단위, 아래는 `26.06`. */
function MonthlyBars({ buckets }: { buckets: RevenueBucket[] }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  const total = buckets.reduce((sum, bucket) => sum + bucket.amount, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-gray-900">월별 매출</h3>
        <span className="text-xs text-gray-400">매출 상태 · 기간 시작월</span>
        <span className="ml-auto text-sm font-semibold text-gray-900">합계 {won(total)}</span>
      </div>
      {buckets.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">이 기간에 매출이 없습니다.</p>
      ) : (
        <div className="flex h-44 items-end gap-2 overflow-x-auto border-b border-gray-200 pb-1">
          {buckets.map((bucket) => (
            <div
              key={bucket.key}
              title={`${bucket.key} ${won(bucket.amount)} · ${bucket.count}건`}
              className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="text-[11px] whitespace-nowrap text-gray-600">
                {formatCount(Math.round(bucket.amount / 10_000))}만
              </span>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className="w-3/5 max-w-10 rounded-t bg-blue-500"
                  style={{ height: `${max ? Math.max(3, (bucket.amount / max) * 100) : 3}%` }}
                />
              </div>
              <span className="text-[11px] text-gray-500">{bucket.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 이름 · 막대 · 금액 한 줄씩. 종류별·속성별·회사별이 같은 모양이다. */
function HorizontalBars({ buckets }: { buckets: RevenueBucket[] }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  if (buckets.every((bucket) => bucket.amount === 0 && bucket.count === 0)) {
    return <p className="py-4 text-sm text-gray-400">이 기간에 매출이 없습니다.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {buckets.map((bucket) => (
        <li
          key={bucket.key}
          className="grid grid-cols-[6.5rem_minmax(0,1fr)_8rem] items-center gap-2 text-sm"
        >
          <span className="truncate text-gray-700" title={bucket.label}>
            {bucket.label}
          </span>
          <span className="h-3 rounded-sm bg-gray-100">
            <span
              className="block h-full rounded-sm bg-blue-400"
              style={{ width: `${max ? Math.max(2, (bucket.amount / max) * 100) : 2}%` }}
            />
          </span>
          <span className="text-right text-gray-900 [font-variant-numeric:tabular-nums]">
            {won(bucket.amount)}
            <span className="ml-1 text-xs text-gray-400">{bucket.count}건</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
