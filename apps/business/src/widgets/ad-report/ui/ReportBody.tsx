'use client';

import { type ReactNode, useMemo } from 'react';
import { enumLabel } from '@ogonggo/api';
import { cn } from '@ogonggo/ui';
import { useFeatureFlag } from '@/shared/api/useFeatureFlag';
import { CONTACT_EMAIL } from '@/shared/config/site';
import { EChart } from '@/shared/ui/EChart';
import { trendOption } from '../lib/chartOptions';
import { costEfficiency, sourceRows, statusCounts } from '../model/derive';
import {
  dotDate,
  formatCount,
  formatPercent,
  formatRate,
  formatSeconds,
  shortDate,
  todayYmd,
} from '../model/format';
import type { AdReport } from '../model/types';
import { ComparisonTable } from './ComparisonTable';
import { ScrollFunnel } from './ScrollFunnel';

/**
 * 광고 성과 리포트 본문. 구성과 문구는 통일 양식 시안(2026-11-30, `prd-ad-report-unified-format.md` 5.1)을 따른다:
 * 01 성과(공고 전체와 광고 구좌 비교 표) → 02 공고 몰입도 → 03 타깃 적합도 → 04 날짜별 추이 → 05 인사이트 → 06 비용 효율
 * → 유입 경로별 표 → 지표 설명(접힌 드롭다운). 02 ~ 04 는 광고 구좌 기준만 보인다. 번호는 그려지는 칸에만 01 부터 빈칸 없이
 * 붙인다(`numberSections`). 비용 효율은 플래그 `ad_report_cost_efficiency`, 유입 경로별 표(번호 없음)는
 * `ad_report_source_breakdown` 가 켜졌을 때만 그린다.
 * 용어: 광고 카드를 누른 것은 `광고 클릭`, 그 뒤 공고를 연 것은 `조회`, 지원 버튼을 누른 것은 `지원하기 클릭` 이다.
 */

/** 배너 상품인지. 배너는 상세 페이지가 아니라 스크롤 깊이·체류 시간을 보이지 않는다(2026-11-19 사용자, 계약 5절). */
export const isBannerReport = (report: AdReport) => report.product.category === 'BANNER';

/** 배너가 데려온 상세 숫자가 있는지. 배너 링크가 공고 상세가 아니면 0 이다. */
const hasDetailNumbers = (report: AdReport) =>
  report.summary.views > 0 || report.summary.ctaClicks > 0;

/** 리포트 칸. PDF 가 이 칸의 아래 끝에서만 페이지를 나눈다(`data-pdf-block`). */
function Section({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section data-pdf-block className="flex min-w-0 flex-col gap-5">
      <div>
        <h3 className="text-[15px] font-bold break-keep text-gray-950">{title}</h3>
        {description ? (
          <p className="mt-1.5 text-[13px] leading-relaxed break-keep text-gray-500">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** 칸 안의 기준 줄. 알약 하나와 한 줄 설명으로, 아래 숫자가 광고 구좌 기준임을 알린다. */
function BasisLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
        광고 구좌
      </span>
      <span className="text-[13px] break-keep text-gray-500">{children}</span>
    </div>
  );
}

/** 숫자 타일. 긴 문장 값(`long`)은 줄바꿈을 허용하고 작게 보인다. */
function Tile({
  label,
  value,
  hint,
  long,
}: {
  label: string;
  value: string;
  hint: string;
  long?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[18px] border border-gray-200 bg-white px-[18px] py-4">
      <span className="text-xs text-gray-500">{label}</span>
      <span
        className={cn(
          'font-bold tabular-nums',
          long ? 'text-lg leading-normal' : 'text-2xl whitespace-nowrap',
        )}
      >
        {value}
      </span>
      <span className="text-xs leading-relaxed break-keep whitespace-pre-line text-gray-500">
        {hint}
      </span>
    </div>
  );
}

/** 01. 성과: 공고 전체와 광고 구좌를 표 하나에 나란히 놓고 비교한다. KPI 는 지원 전환율이다. */
function PerformanceSection({ report, no }: { report: AdReport; no: string }) {
  const banner = isBannerReport(report);
  return (
    <Section
      title={
        <>
          {no} · 성과 — 공고 전체와 광고 구좌{' '}
          <span className="ml-1.5 inline-block rounded-full bg-blue-600 px-2.5 py-1 align-middle text-xs font-bold whitespace-nowrap text-white">
            KPI 지원 전환율
          </span>
        </>
      }
      description="공고 전체는 모든 경로를 합친 숫자, 광고 구좌는 이 상품의 광고로 들어온 것만이에요. 같은 지표를 같은 식으로 셌어요."
    >
      <ComparisonTable report={report} banner={banner} />
    </Section>
  );
}

/** 02. 공고 몰입도: 광고 구좌로 공고를 연 사람이 스크롤을 어디까지 내렸는지(깔때기)와 평균 스크롤·체류. 배너는 상세 페이지가 아니라 없다. */
function EngagementSection({ report, no }: { report: AdReport; no: string }) {
  const { summary } = report;
  const steps = summary.scrollFunnel ?? [];
  const opened = steps[0]?.visitors ?? 0;
  return (
    <Section title={`${no} · 공고 몰입도 — 공고를 연 사람 기준`}>
      <BasisLine>광고 카드로 공고를 연 사람</BasisLine>
      {opened === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">아직 공고를 연 사람이 없어요.</p>
      ) : (
        <ScrollFunnel
          steps={steps}
          avgScrollPercent={formatPercent(summary.avgScrollPercent)}
          avgDuration={formatSeconds(summary.avgDurationSeconds)}
        />
      )}
    </Section>
  );
}

const TH =
  'bg-gray-50 px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-gray-600 first:text-left';
const TD = 'border-t border-gray-200 px-4 py-3 text-right whitespace-nowrap first:text-left';

/** 03. 타깃 적합도: 희망 직무(막대와 표), 타깃 직무 일치율, 로그인 회원 비중, 신분·학년. 로그인 회원만 센다. */
function AudienceSection({ report, no }: { report: AdReport; no: string }) {
  const { audience, summary, byJobField } = report;
  const { targetMatch, targetJobFields, byGrade } = audience;
  const max = Math.max(1, ...byJobField.map((row) => row.memberUniqueVisitors));
  const status = statusCounts(byGrade);
  const grades = byGrade.filter((row) => row.grade != null && row.memberUniqueVisitors > 0);
  const unit = isBannerReport(report) ? '배너' : '광고 카드';
  return (
    <Section
      title={`${no} · 타깃 적합도 — 로그인한 회원만 집계`}
      description="희망 직무가 여럿인 회원은 직무마다 한 번씩 세서 합이 회원 수보다 클 수 있어요. 막대는 순 방문 회원 수예요."
    >
      <BasisLine>{unit}로 공고를 연 회원</BasisLine>
      {byJobField.length === 0 ? (
        <p className="py-2 text-sm text-gray-500">아직 공고를 연 로그인 회원이 없어요.</p>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-3 pt-1.5">
            {byJobField.map((row) => (
              <div
                key={row.jobField ?? 'none'}
                className="grid grid-cols-[96px_minmax(0,1fr)_52px] items-center gap-2.5 text-[13px]"
              >
                <span className="whitespace-nowrap">{row.label}</span>
                <span
                  className="h-[22px] rounded-md bg-blue-600"
                  style={{ width: `${(row.memberUniqueVisitors / max) * 100}%` }}
                />
                <span className="text-right font-bold whitespace-nowrap tabular-nums">
                  {formatCount(row.memberUniqueVisitors)}명
                </span>
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-[1_1_420px] overflow-x-auto rounded-2xl border border-gray-200">
            <table
              aria-label="광고 구좌 희망 직무별 회원"
              className="w-full border-collapse text-sm tabular-nums"
            >
              <thead>
                <tr>
                  <th scope="col" className={TH}>
                    희망 직무
                  </th>
                  <th scope="col" className={TH}>
                    순 방문 회원
                  </th>
                  <th scope="col" className={TH}>
                    회원 조회
                  </th>
                  <th scope="col" className={TH}>
                    지원하기 클릭 회원
                  </th>
                </tr>
              </thead>
              <tbody>
                {byJobField.map((row) => (
                  <tr key={row.jobField ?? 'none'}>
                    <td className={TD}>{row.label}</td>
                    <td className={TD}>{formatCount(row.memberUniqueVisitors)}</td>
                    <td className={TD}>{formatCount(row.memberViews)}</td>
                    <td className={TD}>{formatCount(row.ctaUniqueMembers)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
        <Tile
          label="타깃 직무 일치율"
          value={formatRate(targetMatch.rate)}
          hint={
            targetJobFields.length === 0
              ? '이 광고에는 타깃 직군이 없어 계산하지 않아요'
              : `${targetJobFields.map((field) => enumLabel('JobField', field)).join(', ')}을 하나라도 희망하는 회원 ${formatCount(targetMatch.matchedMembers)}명\n÷ 공고를 연 회원 ${formatCount(targetMatch.members)}명`
          }
        />
        <Tile
          label="로그인 회원 비중"
          value={`${formatCount(summary.memberUniqueVisitors)}명 / ${formatCount(summary.uniqueVisitors)}명`}
          hint={`${unit}로 공고를 연 사람 중 회원`}
        />
        <Tile
          long
          label="신분 · 학년"
          value={`재학 ${formatCount(status.studying)} · 졸업 ${formatCount(status.graduated)}${status.unset > 0 ? ` · 미설정 ${formatCount(status.unset)}` : ''}`}
          hint={
            grades.length > 0
              ? grades
                  .map((row) => `${row.label} ${formatCount(row.memberUniqueVisitors)}`)
                  .join(' · ')
              : '학년을 적은 회원이 없어요'
          }
        />
      </div>
    </Section>
  );
}

/** 비용 효율. 광고비는 상품 정가다. 정가가 없는 견적 문의 상품과 정가 0원(무료) 상품은 칸을 그리지 않는다. */
function CostSection({ report, no }: { report: AdReport; no: string }) {
  const cost = costEfficiency(report, isBannerReport(report));
  if (!cost) return null;
  return (
    <Section
      title={`${no} · 비용 효율`}
      description={
        cost.prorated
          ? `정가 ${formatCount(report.product.price ?? 0)}원 중 게시 ${cost.prorated[1]}일 가운데 ${cost.prorated[0]}일치 ${formatCount(Math.round(cost.cost))}원 기준이에요. 무료 혜택이라면 정가 기준으로 환산해서 보여줘요.`
          : `광고비 ${formatCount(Math.round(cost.cost))}원 기준이에요. 무료 혜택이라면 정가 기준으로 환산해서 보여줘요.`
      }
    >
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
        {cost.items.map((item) => (
          <Tile key={item.label} label={item.label} value={item.value} hint={item.sub} />
        ))}
      </div>
    </Section>
  );
}

const SOURCE_TH =
  'bg-gray-50 px-4 py-3 text-right text-[13px] font-medium whitespace-nowrap text-gray-600 first:text-left';

/** 유입 경로별 조회와 지원하기 클릭. 번호 없는 칸이고 플래그가 꺼져 있으면 그리지 않는다. 합계 줄은 01 성과의 공고 전체 열과 같다. */
function SourceSection({ report }: { report: AdReport }) {
  const rows = sourceRows(report, isBannerReport(report) ? 'BANNER' : 'AD_CARD', (source) =>
    enumLabel('ContentEventSource', source),
  );
  if (rows.length === 0) return null;
  return (
    <Section
      title="유입 경로별 조회와 지원하기 클릭"
      description="경로별 합계가 01 성과의 공고 전체 숫자와 같아요."
    >
      <div className="overflow-x-auto rounded-2xl border border-gray-200">
        <table
          aria-label="유입 경로별 조회와 지원하기 클릭"
          className="w-full min-w-[480px] border-collapse text-sm tabular-nums"
        >
          <thead>
            <tr>
              <th scope="col" className={SOURCE_TH}>
                유입 경로
              </th>
              <th scope="col" className={SOURCE_TH}>
                조회
              </th>
              <th scope="col" className={SOURCE_TH}>
                지원하기 클릭
              </th>
              <th scope="col" className={SOURCE_TH}>
                지원 전환율
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className={cn(row.total && 'bg-gray-50 font-bold')}>
                <th
                  scope="row"
                  className={cn(TD, 'text-left font-normal', row.total && 'font-bold')}
                >
                  {row.label}
                </th>
                <td className={TD}>{row.views}</td>
                <td className={TD}>{row.ctaClicks}</td>
                <td className={TD}>{row.applyRate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/** 04. 날짜별 추이: 노출 막대와 조회·지원하기 클릭 선의 콤보 차트. 수집 시작일 앞 날짜는 "집계 전" 이다. */
function TrendSection({ report, no }: { report: AdReport; no: string }) {
  const banner = isBannerReport(report);
  // 배너 링크가 공고 상세가 아니면 조회와 지원하기 클릭이 0 뿐이라, 배너를 누른 횟수 한 줄만 그린다.
  const detail = !banner || hasDetailNumbers(report);
  const today = todayYmd();
  const option = useMemo(
    () => trendOption(report.daily, report.collectedSince, detail),
    [report, detail],
  );
  const todayIncluded = report.to === today && today >= report.collectedSince;
  return (
    <Section title={`${no} · 날짜별 추이`}>
      <BasisLine>
        {banner ? '배너' : '광고 카드'} 기준 · 왼쪽 눈금은 노출, 오른쪽 눈금은{' '}
        {detail ? '조회와 지원하기 클릭' : '광고 클릭'}
      </BasisLine>
      <EChart option={option} height={280} />
      {todayIncluded ? (
        <p className="text-[13px] break-keep text-gray-500">
          {shortDate(today).replace('.', '/')}은 오늘 집계 중이라 하루치가 다 반영되지 않았어요.
        </p>
      ) : null}
    </Section>
  );
}

/** 05. 인사이트와 다음 제안. 운영자가 써서 보낸 것만 온다. 없으면 칸을 그리지 않는다. */
function InsightsSection({ report, no }: { report: AdReport; no: string }) {
  const insights = report.insights ?? [];
  if (insights.length === 0) return null;
  return (
    <Section title={`${no} · 인사이트와 다음 제안 — 오공고가 본 이번 광고`}>
      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {insights.map((insight, index) => (
          <li
            key={index}
            className="flex flex-col gap-2 rounded-[18px] border border-gray-200 bg-white p-5"
          >
            <p className="text-base font-bold break-keep">{insight.title}</p>
            <p className="text-sm leading-[1.7] break-keep whitespace-pre-line text-gray-700">
              {insight.body}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * 지표 정의. 배너 리포트에서는 `scroll` 이 붙은 줄(스크롤·체류)을, 비용 효율 플래그가 꺼져 있으면 `cost` 가 붙은 줄을
 * 뺀다. 앞 열 개는 목업의 문구다.
 */
const DEFINITIONS: readonly (readonly [string, string, ('scroll' | 'cost')?])[] = [
  ['노출', '광고 카드가 화면에 절반 이상, 1초 넘게 보인 횟수'],
  [
    '도달',
    '기간 동안 광고 카드를 본 서로 다른 사람 수 (회원, 비회원은 익명 방문자 ID 기준). 날짜별 표는 그날 본 서로 다른 사람 수',
  ],
  ['평균 빈도', '노출 ÷ 도달. 한 사람이 같은 광고를 평균 몇 번 봤는지'],
  ['조회', '공고를 연 횟수. 광고 구좌는 카드를 누른 횟수로 셈'],
  ['조회한 사람', '공고를 연 서로 다른 사람 수. 광고 구좌는 광고를 눌러 연 사람'],
  ['조회율', '조회 ÷ 노출'],
  ['지원 전환율', '지원하기 클릭 ÷ 조회'],
  [
    '지원하기 클릭',
    '공고의 지원하기 버튼을 누른 횟수. 이후 외부 지원 페이지의 실제 제출 여부는 알 수 없음',
  ],
  [
    '스크롤 깊이',
    '공고를 연 사람이 25·50·75·100%까지 내렸는지. 사람마다 가장 깊이 내린 값으로 셈',
    'scroll',
  ],
  ['평균 체류', '공고를 열고 떠날 때까지 화면이 보인 시간의 평균', 'scroll'],
  [
    '타깃 직무 일치율',
    '공고를 연 로그인 회원 중 희망 직무의 직군이 광고 공고의 직군과 겹치는 회원 비율',
  ],
  [
    '신분 · 학년',
    '공고를 연 로그인 회원의 프로필 학년. 1~4학년·5학년 이상은 재학, 졸업생은 졸업으로 묶음',
  ],
  ['저장', '기간 안에 대상 공고를 저장했고 지금도 저장 중인 사람 수. 저장을 풀면 빠짐'],
  ['공유', '대상 공고의 링크 복사·공유 창·SNS 공유 횟수'],
  ['비용 효율', '광고비(상품 정가)를 노출, 조회, 지원하기 클릭 수로 나눈 값', 'cost'],
  ['광고 구좌 성과', '광고 카드를 통해 들어온 것만 셈'],
  ['공고 전체 성과', '일반 목록, 검색, 외부 링크 등 모든 유입을 합침'],
];

function Definitions({ report, showCost }: { report: AdReport; showCost: boolean }) {
  const banner = isBannerReport(report);
  const rows = DEFINITIONS.filter(
    ([, , kind]) => !(banner && kind === 'scroll') && !(!showCost && kind === 'cost'),
  );
  return (
    <details data-pdf-block className="group rounded-2xl border border-gray-200 px-5">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold text-gray-900 [&::-webkit-details-marker]:hidden">
        <span className="break-keep">지표는 이렇게 셌어요</span>
        <span className="shrink-0 text-[13px] font-medium text-gray-500" data-pdf-hide>
          <span className="group-open:hidden">펼치기</span>
          <span className="hidden group-open:inline">접기</span>
        </span>
      </summary>
      <div className="flex flex-col gap-3.5 pt-1 pb-5">
        <dl className="grid gap-x-8 md:grid-cols-2">
          {rows.map(([term, description]) => (
            <div
              key={term}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t border-gray-200 py-2 text-[13px] leading-relaxed"
            >
              <dt className="font-bold text-gray-900">{term}</dt>
              <dd className="break-keep text-gray-600">{description}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-gray-500">문의 {CONTACT_EMAIL}</p>
      </div>
    </details>
  );
}

type SectionKey = 'slot' | 'engagement' | 'audience' | 'cost' | 'trend' | 'insights';

/** 타깃 적합도 칸을 그릴지. 본 사람도 희망 직무도 없으면 그리지 않는다. */
const hasAudience = (report: AdReport) =>
  !(report.summary.uniqueVisitors === 0 && report.byJobField.length === 0);

/**
 * 칸 번호. 그려지는 칸에만 01 부터 빈칸 없이 붙인다(PRD `prd-ad-price-feature-flag.md` D4): 비용 효율이 플래그로 빠지거나
 * 배너라서 몰입도가 없을 때 고객이 빠진 칸이 있다고 읽지 않게 하려는 것이다. 그려지지 않는 칸은 빈 문자열이다.
 */
function numberSections(report: AdReport, showCost: boolean): Record<SectionKey, string> {
  const banner = isBannerReport(report);
  const shown: [SectionKey, boolean][] = [
    ['slot', true],
    ['engagement', !banner],
    ['audience', hasAudience(report)],
    ['trend', true],
    ['insights', (report.insights ?? []).length > 0],
    ['cost', showCost && costEfficiency(report, banner) != null],
  ];
  const numbers: Record<SectionKey, string> = {
    slot: '',
    engagement: '',
    audience: '',
    cost: '',
    trend: '',
    insights: '',
  };
  let next = 0;
  for (const [key, show] of shown) {
    if (show) numbers[key] = String(++next).padStart(2, '0');
  }
  return numbers;
}

/**
 * 리포트 본문. 기간이 수집 시작일보다 앞이면 그 앞은 "집계 전" 이다. 기간 전체가 그렇다면 숫자 대신 안내만 보인다.
 * 배너 상품은 스크롤 깊이·체류 시간(03)을 보이지 않는다. `showCostEfficiency` 는 플래그 `ad_report_cost_efficiency` 가
 * 켜졌는지이고, 꺼져 있으면 비용 효율 칸과 지표 정의의 비용 효율 줄을 그리지 않는다.
 */
export function ReportBody({
  report,
  showCostEfficiency,
}: {
  report: AdReport;
  showCostEfficiency: boolean;
}) {
  const showSourceBreakdown = useFeatureFlag('ad_report_source_breakdown');
  const allBefore = report.to < report.collectedSince;
  const partlyBefore = !allBefore && report.from < report.collectedSince;

  if (allBefore) {
    return (
      <div className="flex flex-col gap-4">
        <p
          data-pdf-block
          className="rounded-2xl border border-gray-200 bg-gray-50 px-5 py-10 text-center text-sm break-keep text-gray-600"
        >
          이 기간({dotDate(report.from)} ~ {dotDate(report.to)})은 집계 전이에요. 성과 숫자는{' '}
          {dotDate(report.collectedSince)}부터 모으고 있어요.
        </p>
        <Definitions report={report} showCost={showCostEfficiency} />
      </div>
    );
  }

  const no = numberSections(report, showCostEfficiency);
  return (
    <div className="flex flex-col gap-6">
      {partlyBefore ? (
        <p className="rounded-lg bg-gray-50 px-4 py-3 text-sm break-keep text-gray-600">
          {dotDate(report.collectedSince)} 이전은 집계 전이에요. 성과 숫자는 그날부터 모으고 있어
          요약 숫자에 그 앞 날짜는 들어가지 않아요.
        </p>
      ) : null}
      <PerformanceSection report={report} no={no.slot} />
      {isBannerReport(report) ? null : <EngagementSection report={report} no={no.engagement} />}
      {hasAudience(report) ? <AudienceSection report={report} no={no.audience} /> : null}
      <TrendSection report={report} no={no.trend} />
      <InsightsSection report={report} no={no.insights} />
      {showCostEfficiency ? <CostSection report={report} no={no.cost} /> : null}
      {showSourceBreakdown ? <SourceSection report={report} /> : null}
      <Definitions report={report} showCost={showCostEfficiency} />
    </div>
  );
}
