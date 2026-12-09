import { useState } from 'react';
import { Select, cn } from '@ogonggo/ui';
import {
  REVENUE_PERIOD_OPTIONS,
  type RevenueBucket,
  type RevenuePeriod,
  inPeriod,
  missingPaymentCount,
  monthlyTotals,
  periodMonths,
  summarize,
  totalsByCompany,
  totalsByKind,
  totalsByOption,
} from '@/entities/sales-revenue/model/aggregate';
import type { SalesRevenue, SalesRevenueOptions } from '@/entities/sales-revenue/model/types';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { formatCount } from '@/shared/lib/format';

const won = (amount: number) => `${formatCount(amount)}원`;

/** 막대 위 짧은 금액. 만원 단위이고 1억 이상은 억 단위(소수 한 자리)다. */
const shortWon = (amount: number) =>
  amount >= 100_000_000
    ? `${(amount / 100_000_000).toFixed(1).replace(/\.0$/, '')}억`
    : `${formatCount(Math.round(amount / 10_000))}만`;

/** 처음 나눠 볼 속성. `유형` 이 있으면 그것, 없으면 첫 선택 속성이다. */
const DEFAULT_BREAKDOWN = '유형';

/**
 * 매출 대시보드. 옛 세일즈 대시보드의 월별 매출 막대를 옮기고 요약·종류별·속성별·회사별 합계를 더했다. 차트 라이브러리 없이
 * div 막대로 그린다.
 *
 * 숫자는 아래 표의 필터 결과(`rows`)에 이 위의 기간을 더 건 것이다. 노션처럼 표에 필터를 걸면 대시보드도 바뀐다. 합계는 묶음이
 * `매출로 셈` 인 상태만 세고, 진행 중 금액은 묶음이 `진행 중` 인 상태의 합이다(상태 컬럼 메뉴에서 고친다).
 *
 * 배경은 흰색이다(2026-12-09 사용자, 회색 칸이 마음에 들지 않음). 요약 칸과 기간 탭은 옅은 테두리로 가른다.
 *
 * 요약 칸 아래에 승인됐지만 결제 금액이 비어 있는 광고 계약 수를 한 줄로 적는다(0건이면 숨김). 같은 기간·필터 안의 수다.
 *
 * 읽기 쉽게(2026-12-09 사용자): 월별은 기간의 달을 모두 칸으로 두어 막대가 화면 끝까지 흩어지지 않게 하고, 막대 폭은 24px 로
 * 묶는다. 가로 막대는 이름 칸을 넓히고 금액 옆에 매출 합계 대비 비율을 적는다.
 */
export function RevenueDashboard({
  rows,
  filtered,
  properties,
  options,
  today,
}: {
  rows: SalesRevenue[];
  /** 표에 필터가 걸려 있는지. 걸려 있으면 그 사실을 적는다. */
  filtered: boolean;
  properties: SalesTableProperty[];
  options: SalesRevenueOptions;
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
  const summary = summarize(scoped, options);
  const missingPayments = missingPaymentCount(scoped);
  const monthly = monthlyTotals(scoped, options, periodMonths(scoped, period, today));
  const groupNames = (group: string) =>
    options.statuses
      .filter((option) => option.group === group)
      .map((option) => option.name)
      .join('·');

  return (
    <section className="mb-6 flex flex-col gap-5 rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-gray-900">매출 대시보드</h2>
        <span className="text-xs text-gray-500">
          {filtered ? '아래 표의 필터를 따름 · ' : ''}기간 시작일 기준
        </span>
        <div
          role="tablist"
          aria-label="기간"
          className="ml-auto flex h-8 rounded-lg border border-gray-200 bg-white p-[3px]"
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
                  ? 'bg-blue-50 font-bold text-blue-700'
                  : 'text-gray-600 hover:text-gray-900',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <SummaryTile
          label="매출 합계"
          value={won(summary.revenue)}
          note={`${summary.revenueCount}건 · ${groupNames('REVENUE') || '매출로 세는 상태 없음'}`}
        />
        <SummaryTile
          label="진행 중 금액"
          value={won(summary.pending)}
          note={`${summary.pendingCount}건 · ${groupNames('PENDING') || '진행 중 상태 없음'}`}
        />
        <SummaryTile label="전체 건수" value={`${formatCount(summary.count)}건`} note="모든 상태" />
      </div>
      {missingPayments > 0 ? (
        <p className="-mt-2 text-sm text-gray-600">
          승인됐지만 결제 금액이 비어 있는 계약 {formatCount(missingPayments)}건 · 합계에 0원으로
          들어가요
        </p>
      ) : null}

      <MonthlyBars buckets={monthly} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="flex flex-col gap-3">
          <h3 className="flex h-8 items-center text-sm font-bold text-gray-900">종류별 매출</h3>
          <HorizontalBars buckets={totalsByKind(scoped, options)} total={summary.revenue} />
        </div>
        <div className="flex flex-col gap-3">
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
            <HorizontalBars
              buckets={totalsByOption(scoped, options, breakdown)}
              total={summary.revenue}
            />
          ) : (
            <p className="text-sm text-gray-500">
              표에 선택·다중 선택 속성을 더하면 그 선택지별로 나눠 봐요.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="flex h-8 items-center text-sm font-bold text-gray-900">
            회사별 매출 상위 10
          </h3>
          <HorizontalBars buckets={totalsByCompany(scoped, options)} total={summary.revenue} />
        </div>
      </div>
    </section>
  );
}

function SummaryTile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-gray-200 bg-white px-4 py-3">
      <span className="text-sm font-semibold text-gray-700">{label}</span>
      <span className="text-2xl font-bold text-gray-900 [font-variant-numeric:tabular-nums]">
        {value}
      </span>
      <span className="truncate text-xs text-gray-500" title={note}>
        {note}
      </span>
    </div>
  );
}

/**
 * 월별 매출 세로 막대. 기간의 달마다 칸 하나이고(매출이 없는 달은 빈 칸), 막대는 24px 를 넘지 않는다. 막대 위는 짧은 금액,
 * 아래는 `26.06`. 마우스를 올리면 정확한 금액과 건수가 뜬다.
 */
function MonthlyBars({ buckets }: { buckets: RevenueBucket[] }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  const total = buckets.reduce((sum, bucket) => sum + bucket.amount, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-gray-900">월별 매출</h3>
        <span className="text-xs text-gray-500">기간 시작월 기준</span>
        <span className="ml-auto text-sm font-semibold text-gray-900">합계 {won(total)}</span>
      </div>
      {max === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">이 기간에 매출이 없습니다.</p>
      ) : (
        <div className="flex overflow-x-auto">
          {buckets.map((bucket) => (
            <div
              key={bucket.key}
              title={`${bucket.key} · ${won(bucket.amount)} · ${bucket.count}건`}
              className="flex min-w-14 flex-1 flex-col items-center"
            >
              <div className="flex h-48 w-full flex-col items-center justify-end gap-1 border-b border-gray-300">
                {bucket.amount > 0 ? (
                  <>
                    <span className="text-xs font-semibold whitespace-nowrap text-gray-800">
                      {shortWon(bucket.amount)}
                    </span>
                    <div
                      className="w-6 rounded-t bg-blue-500"
                      style={{ height: `${Math.max(2, (bucket.amount / max) * 85)}%` }}
                    />
                  </>
                ) : null}
              </div>
              <span
                className={cn(
                  'pt-1.5 text-xs',
                  bucket.amount > 0 ? 'text-gray-700' : 'text-gray-400',
                )}
              >
                {bucket.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 이름 · 막대 · 금액 한 줄씩. 종류별·속성별·회사별이 같은 모양이다. 금액 아래에 건수와 매출 합계 대비 비율을 적는다(다중
 * 선택 속성은 선택지마다 세어 비율의 합이 100% 를 넘을 수 있다).
 */
function HorizontalBars({ buckets, total }: { buckets: RevenueBucket[]; total: number }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  if (buckets.every((bucket) => bucket.count === 0)) {
    return <p className="py-4 text-sm text-gray-500">이 기간에 매출이 없습니다.</p>;
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {buckets.map((bucket) => (
        <li
          key={bucket.key}
          title={`${bucket.label} · ${won(bucket.amount)} · ${bucket.count}건`}
          className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3"
        >
          <span className="truncate text-sm text-gray-800">{bucket.label}</span>
          <span className="h-4">
            <span
              className="block h-full rounded-r bg-blue-500"
              style={{ width: `${max ? Math.max(1, (bucket.amount / max) * 100) : 1}%` }}
            />
          </span>
          <span className="flex flex-col items-end leading-tight [font-variant-numeric:tabular-nums]">
            <span className="text-sm font-semibold text-gray-900">{won(bucket.amount)}</span>
            <span className="text-xs text-gray-500">
              {bucket.count}건{total > 0 ? ` · ${Math.round((bucket.amount / total) * 100)}%` : ''}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
