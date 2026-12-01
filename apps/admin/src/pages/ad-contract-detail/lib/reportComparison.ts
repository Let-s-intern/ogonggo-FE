import type { ContractProductReport } from '@/entities/advertisement-contract/api/useContractReport';
import { formatCount, formatRate, isBannerReport, showsDetail } from './reportFormat';

/**
 * 01 성과 비교 표의 값(PRD 5.1). 공고 전체와 광고 구좌를 같은 식으로 센다. 값이 없으면 null 이고 화면은 대시로 보인다.
 * 0 은 센 결과가 0 이라는 뜻이라 대시와 다르다.
 */
export interface ComparisonColumn {
  impressions: number | null;
  reach: number | null;
  avgFrequency: number | null;
  /** 광고 구좌에만 있다. 공고 전체는 항상 null 이다. */
  adClicks: number | null;
  views: number | null;
  uniqueVisitors: number | null;
  ctaClicks: number | null;
}

const ratio = (numerator: number | null, denominator: number | null): number | null =>
  numerator === null || denominator === null || denominator <= 0 ? null : numerator / denominator;

/** 조회율. 두 열 모두 조회 ÷ 노출이다. */
export const viewRateOf = (column: ComparisonColumn) => ratio(column.views, column.impressions);

/**
 * 지원 전환율(KPI). 두 열 모두 지원하기 클릭 ÷ 조회다. 응답의 `summary.ctaClickRate` 는 방문자 단위라 쓰지 않는다.
 */
export const applyRateOf = (column: ComparisonColumn) => ratio(column.ctaClicks, column.views);

const nullable = (value: number | null | undefined): number | null => value ?? null;

/**
 * 공고 전체 열. 대상 공고가 여럿이면 횟수(노출, 조회, 지원하기 클릭)는 합치고, 서로 다른 사람 수(도달, 조회한 사람)와
 * 그 비율(평균 빈도)은 합치지 않고 null 로 둔다. 두 공고를 모두 본 사람이 두 번 세어지기 때문이다. 노출은 하나라도 null 이면
 * null 이다(수집 시작일 앞이 걸린 공고가 있다).
 */
export function totalColumnOf(report: ContractProductReport): ComparisonColumn {
  const targets = report.targets;
  if (targets.length === 0) {
    return {
      impressions: null,
      reach: null,
      avgFrequency: null,
      adClicks: null,
      views: null,
      uniqueVisitors: null,
      ctaClicks: null,
    };
  }
  const only = targets.length === 1 ? targets[0] : undefined;
  const impressions = targets.map((target) => nullable(target.total.impressions));
  return {
    impressions: impressions.some((value) => value === null)
      ? null
      : impressions.reduce<number>((sum, value) => sum + (value ?? 0), 0),
    reach: nullable(only?.total.reach),
    avgFrequency: nullable(only?.total.avgFrequency),
    adClicks: null,
    views: targets.reduce((sum, target) => sum + target.total.views, 0),
    uniqueVisitors: only ? only.total.uniqueVisitors : null,
    ctaClicks: targets.reduce((sum, target) => sum + target.total.ctaClicks, 0),
  };
}

/**
 * 광고 구좌 열. 배너는 링크가 공고 상세가 아니면 조회와 지원하기 클릭을 세지 않는다(`showsDetail`). 센 값이 없다는 뜻이라
 * 0 이 아니라 null 이다.
 */
export function adColumnOf(report: ContractProductReport): ComparisonColumn {
  const { summary, audience } = report;
  const detail = showsDetail(report);
  return {
    impressions: summary.impressions,
    reach: nullable(audience.reach),
    avgFrequency: nullable(audience.avgFrequency),
    adClicks: summary.adClicks,
    views: detail ? summary.views : null,
    uniqueVisitors: detail ? summary.uniqueVisitors : null,
    ctaClicks: detail ? summary.ctaClicks : null,
  };
}

export type VersusTone = 'plain' | 'up' | 'down';

export interface ComparisonRow {
  key: string;
  label: string;
  sub: string;
  total: string;
  ad: string;
  /** 공고 전체 대비. 개수는 비중, 비율은 차이(%p). */
  versus: string;
  /** 비율이 공고 전체보다 높으면 `up`, 같거나 낮으면 `down`. 개수 행은 `plain`. 파란 강조는 높을 때만 쓴다. */
  tone: VersusTone;
  kpi: boolean;
}

const people = (value: number | null) => (value === null ? '-' : `${formatCount(value)}명`);
const times = (value: number | null) => (value === null ? '-' : `${value.toFixed(1)}회`);

/** 광고 구좌가 공고 전체에서 차지하는 비중. 100% 를 넘으면 100% 로 막는다. */
function shareText(ad: number | null, total: number | null): string {
  if (ad === null || total === null || total <= 0) return '-';
  return `공고 전체의 ${formatRate(Math.min(1, ad / total))}`;
}

/** 두 비율의 차이를 `+2.2%p` 로. 소수 첫째 자리가 같으면 `0.0%p` 다. */
function pointDifference(
  ad: number | null,
  total: number | null,
): { text: string; tone: VersusTone } {
  if (ad === null || total === null) return { text: '-', tone: 'plain' };
  const points = Math.round((ad - total) * 1000) / 10;
  const sign = points > 0 ? '+' : points < 0 ? '-' : '';
  return {
    text: `${sign}${Math.abs(points).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%p`,
    tone: points > 0 ? 'up' : 'down',
  };
}

export function comparisonRowsOf(report: ContractProductReport): ComparisonRow[] {
  const banner = isBannerReport(report);
  const total = totalColumnOf(report);
  const ad = adColumnOf(report);
  // 배너 노출은 대상 공고가 없을 수 있어 공고 전체에 들어가지 않는다. 비중이 100% 를 넘어 보일 수 있어 비운다.
  const versusOf = (text: string) => (banner ? '-' : text);
  const countRow = (
    key: string,
    label: string,
    sub: string,
    pick: (column: ComparisonColumn) => number | null,
    show: (value: number | null) => string = (value) => formatCount(value),
  ): ComparisonRow => ({
    key,
    label,
    sub,
    total: show(pick(total)),
    ad: show(pick(ad)),
    versus: versusOf(shareText(pick(ad), pick(total))),
    tone: 'plain',
    kpi: false,
  });
  const rateRow = (
    key: string,
    label: string,
    sub: string,
    rateOf: (column: ComparisonColumn) => number | null,
    kpi = false,
  ): ComparisonRow => {
    const difference = banner
      ? { text: '-', tone: 'plain' as const }
      : pointDifference(rateOf(ad), rateOf(total));
    return {
      key,
      label,
      sub,
      total: formatRate(rateOf(total)),
      ad: formatRate(rateOf(ad)),
      versus: difference.text,
      tone: difference.tone,
      kpi,
    };
  };
  return [
    countRow('impressions', '노출', '화면에 보인 횟수', (column) => column.impressions),
    countRow('reach', '도달', '본 서로 다른 사람 수', (column) => column.reach, people),
    {
      key: 'avgFrequency',
      label: '평균 빈도',
      sub: '노출 ÷ 도달',
      total: times(total.avgFrequency),
      ad: times(ad.avgFrequency),
      versus: '-',
      tone: 'plain',
      kpi: false,
    },
    {
      key: 'adClicks',
      label: '광고 클릭',
      sub: banner ? '배너를 누른 횟수' : '광고 카드를 누른 횟수',
      total: '-',
      ad: formatCount(ad.adClicks),
      versus: '-',
      tone: 'plain',
      kpi: false,
    },
    countRow('views', '조회', '공고를 연 횟수', (column) => column.views),
    countRow(
      'uniqueVisitors',
      '조회한 사람',
      '공고를 연 서로 다른 사람',
      (column) => column.uniqueVisitors,
      people,
    ),
    rateRow('viewRate', '조회율', '조회 ÷ 노출', viewRateOf),
    countRow('ctaClicks', '지원하기 클릭', '지원 버튼을 누른 횟수', (column) => column.ctaClicks),
    rateRow('applyRate', '지원 전환율 · KPI', '지원하기 클릭 ÷ 조회', applyRateOf, true),
  ];
}

export interface SourceRow {
  key: string;
  label: string;
  views: number;
  ctaClicks: number;
  /** 지원하기 클릭 ÷ 조회. 조회가 0 이면 null. */
  applyRate: number | null;
  total: boolean;
}

/**
 * 유입 경로별 표의 행. 대상 공고가 여럿이면 경로마다 합친다. 마지막 줄은 01 성과의 공고 전체 열과 같은 합계다. 경로별 값을
 * 더한 것이 아니라 공고 전체 값을 그대로 적어, 어긋나면 눈에 띄게 한다.
 */
export function sourceRowsOf(
  report: ContractProductReport,
  labels: Record<string, string>,
): SourceRow[] {
  if (report.targets.length === 0) return [];
  const order = report.targets[0]?.bySource.map((item) => item.source) ?? [];
  const rows: SourceRow[] = order.map((source) => {
    const items = report.targets.flatMap((target) =>
      target.bySource.filter((item) => item.source === source),
    );
    const views = items.reduce((sum, item) => sum + item.views, 0);
    const ctaClicks = items.reduce((sum, item) => sum + item.ctaClicks, 0);
    return {
      key: source,
      label:
        source === 'AD_CARD'
          ? `${labels[source] ?? source} (광고 구좌)`
          : (labels[source] ?? source),
      views,
      ctaClicks,
      applyRate: ratio(ctaClicks, views),
      total: false,
    };
  });
  const total = totalColumnOf(report);
  return [
    ...rows,
    {
      key: 'total',
      label: '합계 = 공고 전체',
      views: total.views ?? 0,
      ctaClicks: total.ctaClicks ?? 0,
      applyRate: applyRateOf(total),
      total: true,
    },
  ];
}
