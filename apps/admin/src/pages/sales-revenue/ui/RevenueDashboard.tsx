import { useState } from 'react';
import { Select, cn } from '@ogonggo/ui';
import {
  REVENUE_PERIOD_OPTIONS,
  type RevenueBucket,
  type RevenuePeriod,
  axisTicks,
  byAmountDesc,
  inPeriod,
  isRevenue,
  monthlyTotals,
  paidDealsByDate,
  periodMonths,
  revenueHeadline,
  totalsByCompany,
  totalsByManager,
  totalsByOption,
  undatedRevenue,
} from '@/entities/sales-deal/model/aggregate';
import { dealProductName } from '@/entities/sales-deal/model/board';
import { type SalesDeal, dealAmount, revenueDate } from '@/entities/sales-deal/model/types';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import { formatCount } from '@/shared/lib/format';

const won = (amount: number) => `${formatCount(amount)}원`;

/** 막대 위·축의 짧은 금액. 만원 단위이고 1억 이상은 억 단위(소수 한 자리)다. */
const shortWon = (amount: number) =>
  amount >= 100_000_000
    ? `${(amount / 100_000_000).toFixed(1).replace(/\.0$/, '')}억`
    : amount === 0
      ? '0'
      : `${formatCount(Math.round(amount / 10_000))}만`;

/** 처음 나눠 볼 속성. `유형`·`상품` 이 있으면 그것, 없으면 첫 선택 속성이다. */
const PRODUCT_NAMES = ['유형', '상품'];

/**
 * 매출 탭의 대시보드(2026-12-09 사용자, PRD `prd-sales-deal-board.md` 10). 실제 결제된 매출만 보인다. 매출은 딜에 연결한 광고
 * 계약이 승인·진행 중·완료이고 결제 완료인 것의 결제 금액이다(PRD `prd-sales-deal-contract-split.md` 3장). 미결제·진행 중
 * 숫자는 목록 탭의 한 줄 요약과 리드 상세가 맡는다. 매출 날짜는 계약 결제일이고, 결제일이 없는 매출은 월별 막대에 넣지 않고
 * 막대 아래 `결제일 없음` 으로 따로 센다. 기간 탭은 결제일로 거르므로 `전체` 만 결제일 없는 딜을 넣는다.
 * 차트 라이브러리 없이 div 막대로 그린다. 색은 파랑 한 계열이고 이름·금액은 자르지 않고 줄을 바꾼다.
 *
 * - 맨 위 숫자: 이번 달 매출, 올해 매출, 결제 건수(아래 기간).
 * - 월별 매출: 최근 12개월 넓은 세로 막대. 축 눈금과 막대 위 금액을 둔다. 기간 탭과 무관하다.
 * - 상품별(선택 속성, 처음은 `유형`·`상품`)·회사별·담당자별: 가로 막대(이름, 금액, 건수, 비율), 큰 순. 기간 탭을 따른다.
 * - 결제 완료 목록: 기간 안의 결제 완료 딜을 결제일이 늦은 순으로 읽기만 한다. 줄을 누르면 그 딜의 딜 보기가 뜬다.
 *   딜을 고치는 표는 목록 탭에 있다.
 */
export function RevenueDashboard({
  deals,
  properties,
  today,
  onOpenDeal,
}: {
  deals: SalesDeal[];
  properties: SalesTableProperty[];
  today: string;
  onOpenDeal: (deal: SalesDeal) => void;
}) {
  const [period, setPeriod] = useState<RevenuePeriod>('last12');
  const choices = properties.filter(
    (property) => property.type === 'SELECT' || property.type === 'MULTI_SELECT',
  );
  const [breakdownId, setBreakdownId] = useState<string | null>(null);
  const breakdown =
    choices.find((property) => property.id === breakdownId) ??
    choices.find((property) => PRODUCT_NAMES.includes(property.name)) ??
    choices[0];

  const paid = deals.filter(isRevenue);
  const scoped = inPeriod(paid, period, today);
  const headline = revenueHeadline(paid, today);
  const scopedHeadline = revenueHeadline(scoped, today);
  const scopedTotal = scoped.reduce((sum, deal) => sum + (dealAmount(deal) ?? 0), 0);
  const monthly = monthlyTotals(paid, periodMonths(paid, 'last12', today));
  const undated = undatedRevenue(paid);
  const periodLabel = REVENUE_PERIOD_OPTIONS.find((option) => option.value === period)?.label ?? '';

  return (
    <section className="mb-6 flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-gray-900">매출</h2>
        <span className="text-xs text-gray-500">
          계약이 승인·진행 중·완료이고 결제 완료인 딜만 · 매출 날짜는 계약 결제일
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <SummaryTile
          label="이번 달 매출"
          value={won(headline.thisMonth)}
          note={today.slice(0, 7)}
        />
        <SummaryTile
          label="올해 매출"
          value={won(headline.thisYear)}
          note={`${today.slice(0, 4)}년`}
        />
        <SummaryTile
          label="결제 건수"
          value={`${formatCount(scopedHeadline.paidCount)}건`}
          note={`${periodLabel} · ${won(scopedTotal)}`}
        />
      </div>

      <MonthlyBars buckets={monthly} />
      {undated.count > 0 ? (
        <p className="-mt-3 text-xs text-gray-500">
          결제일 없음 {formatCount(undated.count)}건 · {won(undated.amount)} (월별 매출에 넣지
          않았어요)
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-5">
        <h3 className="text-sm font-bold text-gray-900">나눠 보기</h3>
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

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="flex flex-col gap-3">
          <div className="flex min-h-8 flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-gray-900">상품별 매출</h3>
            {choices.length > 1 && breakdown ? (
              <Select
                aria-label="나눠 볼 속성"
                options={choices.map((property) => ({ value: property.id, label: property.name }))}
                value={breakdown.id}
                onChange={(event) => setBreakdownId(event.target.value)}
                className="ml-auto h-8 w-36 px-2 text-[13px]"
              />
            ) : null}
          </div>
          {breakdown ? (
            <HorizontalBars
              buckets={byAmountDesc(totalsByOption(scoped, breakdown))}
              total={scopedTotal}
            />
          ) : (
            <p className="text-sm text-gray-500">
              딜 표에 `유형`·`상품` 같은 선택 속성을 더하면 그 선택지별로 나눠 봐요.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="flex min-h-8 items-center text-sm font-bold text-gray-900">
            회사별 매출 상위 10
          </h3>
          <HorizontalBars buckets={totalsByCompany(scoped)} total={scopedTotal} />
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="flex min-h-8 items-center text-sm font-bold text-gray-900">
            담당자별 매출
          </h3>
          <HorizontalBars buckets={totalsByManager(scoped)} total={scopedTotal} />
        </div>
      </div>

      <PaidDealList
        deals={paidDealsByDate(scoped)}
        properties={properties}
        onOpenDeal={onOpenDeal}
      />
    </section>
  );
}

function SummaryTile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-gray-200 bg-white px-4 py-3">
      <span className="text-sm font-semibold text-gray-700">{label}</span>
      <span className="text-2xl font-bold break-all text-gray-900 [font-variant-numeric:tabular-nums]">
        {value}
      </span>
      <span className="text-xs text-gray-500">{note}</span>
    </div>
  );
}

/**
 * 월별 매출 세로 막대(최근 12개월). 왼쪽에 축 눈금(만원·억), 가로 보조선, 막대 위 짧은 금액, 아래 `26.06`. 막대는 칸의 60%
 * 폭(최대 48px)이다. 마우스를 올리면 정확한 금액과 건수가 뜬다.
 */
function MonthlyBars({ buckets }: { buckets: RevenueBucket[] }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  const ticks = axisTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const total = buckets.reduce((sum, bucket) => sum + bucket.amount, 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-gray-900">월별 매출</h3>
        <span className="text-xs text-gray-500">최근 12개월</span>
        <span className="ml-auto text-sm font-semibold text-gray-900">합계 {won(total)}</span>
      </div>
      {max === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">최근 12개월에 매출이 없습니다.</p>
      ) : (
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2">
          {/* 축 눈금. 막대 판과 같은 높이에 아래부터 놓는다. */}
          <div className="relative h-60" aria-hidden>
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 translate-y-1/2 text-[11px] text-gray-500 [font-variant-numeric:tabular-nums]"
                style={{ bottom: `${(tick / top) * 100}%` }}
              >
                {shortWon(tick)}
              </span>
            ))}
          </div>
          <div className="relative h-60">
            {ticks.map((tick) => (
              <div
                key={tick}
                aria-hidden
                className={cn(
                  'absolute inset-x-0 border-t',
                  tick === 0 ? 'border-gray-300' : 'border-gray-100',
                )}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div className="relative flex h-full items-end">
              {buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  title={`${bucket.key} · ${won(bucket.amount)} · ${bucket.count}건`}
                  className="flex h-full flex-1 flex-col items-center justify-end"
                >
                  {bucket.amount > 0 ? (
                    <>
                      <span className="pb-1 text-[11px] font-semibold whitespace-nowrap text-gray-800 [font-variant-numeric:tabular-nums]">
                        {shortWon(bucket.amount)}
                      </span>
                      <div
                        className="w-3/5 max-w-12 rounded-t bg-blue-500"
                        style={{ height: `${Math.max(1, (bucket.amount / top) * 100)}%` }}
                      />
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <span />
          <div className="flex">
            {buckets.map((bucket) => (
              <span
                key={bucket.key}
                className={cn(
                  'flex-1 pt-1.5 text-center text-xs',
                  bucket.amount > 0 ? 'text-gray-700' : 'text-gray-400',
                )}
              >
                {bucket.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 이름 · 막대 · 금액 한 줄씩, 큰 순. 상품별·회사별·담당자별이 같은 모양이다. 이름은 자르지 않고 줄을 바꾼다. 금액 아래에
 * 건수와 기간 매출 대비 비율을 적는다(다중 선택 속성은 선택지마다 세어 비율의 합이 100% 를 넘을 수 있다).
 */
function HorizontalBars({ buckets, total }: { buckets: RevenueBucket[]; total: number }) {
  const max = Math.max(0, ...buckets.map((bucket) => bucket.amount));
  if (buckets.every((bucket) => bucket.count === 0)) {
    return <p className="py-4 text-sm text-gray-500">이 기간에 매출이 없습니다.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {buckets.map((bucket) => (
        <li
          key={bucket.key}
          title={`${bucket.label} · ${won(bucket.amount)} · ${bucket.count}건`}
          className="grid grid-cols-[minmax(0,7.5rem)_minmax(3rem,1fr)_auto] items-center gap-3"
        >
          <span className="text-sm leading-snug break-words text-gray-800">{bucket.label}</span>
          <span className="h-3.5 rounded-r bg-blue-50">
            <span
              className="block h-full rounded-r bg-blue-500"
              style={{ width: `${max ? Math.max(1, (bucket.amount / max) * 100) : 1}%` }}
            />
          </span>
          <span className="flex flex-col items-end leading-tight [font-variant-numeric:tabular-nums]">
            <span className="text-sm font-semibold whitespace-nowrap text-gray-900">
              {won(bucket.amount)}
            </span>
            <span className="text-xs whitespace-nowrap text-gray-500">
              {bucket.count}건{total > 0 ? ` · ${Math.round((bucket.amount / total) * 100)}%` : ''}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 기간 안의 결제 완료 딜. 읽기만 하고, 줄을 누르면 그 딜의 딜 보기가 뜬다. */
function PaidDealList({
  deals,
  properties,
  onOpenDeal,
}: {
  deals: SalesDeal[];
  properties: SalesTableProperty[];
  onOpenDeal: (deal: SalesDeal) => void;
}) {
  return (
    <div className="flex flex-col gap-2 border-t border-gray-100 pt-5">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-gray-900">결제 완료 {formatCount(deals.length)}건</h3>
        <span className="text-xs text-gray-500">결제일이 늦은 순 · 고치기는 목록 탭에서</span>
      </div>
      {deals.length === 0 ? (
        <p className="py-4 text-sm text-gray-500">이 기간에 결제 완료 딜이 없습니다.</p>
      ) : (
        <div className="max-h-96 overflow-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-semibold whitespace-nowrap">결제일</th>
                <th className="px-3 py-2 font-semibold">딜 이름</th>
                <th className="px-3 py-2 font-semibold">회사</th>
                <th className="px-3 py-2 font-semibold">상품</th>
                <th className="px-3 py-2 text-right font-semibold">금액</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => (
                <tr
                  key={deal.id}
                  data-deal-id={deal.id}
                  onClick={() => onOpenDeal(deal)}
                  className="cursor-pointer border-t border-gray-100 hover:bg-gray-50"
                >
                  <td className="px-3 py-2 whitespace-nowrap text-gray-700 [font-variant-numeric:tabular-nums]">
                    {revenueDate(deal) ?? '-'}
                  </td>
                  <td className="px-3 py-2 break-words text-gray-900">{deal.name}</td>
                  <td className="px-3 py-2 break-words text-gray-700">
                    {deal.salesLead.companyName}
                  </td>
                  <td className="px-3 py-2 break-words text-gray-700">
                    {dealProductName(deal, properties) ?? '-'}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-gray-900 [font-variant-numeric:tabular-nums]">
                    {dealAmount(deal) == null ? '-' : won(dealAmount(deal)!)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
