import { formatCount, formatRate } from './format';
import type { AdReport } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** `2026-11-05` 두 날짜 사이 일수(양 끝 포함). 날짜 문자열은 UTC 자정으로 읽어 시간대에 흔들리지 않는다. */
export function inclusiveDays(from: string, to: string): number {
  const diff = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
  return Math.max(0, Math.round(diff) + 1);
}

/** 게시 진행. 게시 기간 중 오늘까지 지난 날(시작 전 0, 끝난 뒤 전체)과 전체 일수. */
export function publishProgress(
  startDate: string,
  endDate: string,
  today: string,
): { elapsed: number; total: number } {
  const total = inclusiveDays(startDate, endDate);
  const last = today < endDate ? today : endDate;
  return { elapsed: Math.min(total, inclusiveDays(startDate, last)), total };
}

/**
 * 대상 공고들의 게시 기간을 한 줄로 합친다. 시작은 가장 이른 날, 끝은 가장 늦은 날이다. 끝이 하나라도 없으면(상시 채용)
 * 합친 끝도 없다. 값이 모두 없으면 둘 다 null.
 */
export function postingPeriod(targets: AdReport['targets']): {
  start: string | null;
  end: string | null;
} {
  const starts = targets.flatMap((target) => target.publicationStartAt ?? []);
  const ends = targets.flatMap((target) => target.publicationEndAt ?? []);
  return {
    start: starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : null,
    end:
      targets.length > 0 && ends.length === targets.length
        ? ends.reduce((a, b) => (a > b ? a : b))
        : null,
  };
}

/** 분모가 0 이면 null. */
export const ratio = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? numerator / denominator : null;

export interface CostItem {
  label: string;
  /** 계산할 수 없으면(분모 0) `-`. */
  value: string;
  sub: string;
}

export interface CostEfficiency {
  /** 리포트 기간에 해당하는 광고비(원). 기간을 좁혔으면 정가를 일수로 나눈 값이다. */
  cost: number;
  /** 정가 전체가 아니라 일부 기간 몫이면 그 일수 `[리포트 일수, 게시 일수]`. */
  prorated: [number, number] | null;
  items: CostItem[];
}

const won = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}원`;

/**
 * 비용 효율. 광고비는 상품 정가다 — 무료 혜택이어도 정가로 환산한다(2026-11-23 목업). 견적 문의 상품(정가 없음)과
 * 정가 0원(무료) 상품은 null.
 * 기간을 좁히거나 아직 진행 중이면 정가를 게시 일수로 나눠 리포트 일수만큼만 쓴다. 하루치 숫자에 한 달 광고비를 나누면
 * 단가가 부풀기 때문이다.
 */
export function costEfficiency(report: AdReport, banner: boolean): CostEfficiency | null {
  const price = report.product.price;
  if (price == null || price === 0) return null;
  const total = inclusiveDays(report.product.startDate, report.product.endDate);
  const days = inclusiveDays(report.from, report.to);
  const prorated = days > 0 && days < total ? ([days, total] as [number, number]) : null;
  const cost = prorated ? (price * days) / total : price;
  const { summary } = report;
  const per = (count: number) => (count > 0 ? won(cost / count) : '-');
  // 광고 카드는 조회(눌러서 공고를 연 횟수)로, 배너는 클릭으로 나눈다. 광고 카드의 조회는 01 성과 표의 조회와 같은 값이어야
  // 같은 리포트가 두 곳에서 같은 숫자를 보인다(`adClicks` 는 광고 카드를 누른 횟수라 조회와 다를 수 있다).
  const clickLabel = banner ? '클릭' : '조회';
  const clicks = banner ? summary.adClicks : summary.views;
  const items: CostItem[] = [
    {
      label: '노출 1,000회당 비용',
      value: summary.impressions > 0 ? won((cost / summary.impressions) * 1000) : '-',
      sub: `광고비 ÷ ${formatCount(summary.impressions)} × 1,000`,
    },
    {
      label: `${clickLabel}당 비용`,
      value: per(clicks),
      sub: `광고비 ÷ ${clickLabel} ${formatCount(clicks)}`,
    },
  ];
  if (!banner || summary.ctaClicks > 0) {
    items.push({
      label: '지원하기 클릭당 비용',
      value: per(summary.ctaClicks),
      sub: `광고비 ÷ 지원하기 클릭 ${formatCount(summary.ctaClicks)}`,
    });
  }
  return { cost, prorated, items };
}

export const GRADUATE_GRADE = 'GRADUATE';

/**
 * 학년 칸을 목업의 신분으로 묶는다. 오공고에는 신분이 없고 학년만 있어, 1~4학년·5학년 이상은 재학, 졸업생은 졸업으로 본다.
 * 졸업 예정은 따로 받지 않아 나누지 못한다. 학년을 적지 않은 회원은 미설정이다.
 */
export function statusCounts(byGrade: AdReport['audience']['byGrade']): {
  studying: number;
  graduated: number;
  unset: number;
} {
  const sum = (pick: (row: AdReport['audience']['byGrade'][number]) => boolean) =>
    byGrade.filter(pick).reduce((acc, row) => acc + row.memberUniqueVisitors, 0);
  return {
    studying: sum((row) => row.grade != null && row.grade !== GRADUATE_GRADE),
    graduated: sum((row) => row.grade === GRADUATE_GRADE),
    unset: sum((row) => row.grade == null),
  };
}

/** 비교 표의 한 줄. 값은 모두 화면 글자이고 없는 값은 `-` 다(0 은 `0` 으로 보인다). */
export interface ComparisonRow {
  key: string;
  label: string;
  sub: string;
  total: string;
  slot: string;
  versus: string;
  /** KPI 줄. 배경색으로 강조한다. */
  kpi: boolean;
  /** 공고 전체 대비 칸을 파랗게 보일지. 광고 구좌가 높을 때만 true 이고 낮거나 같으면 회색이다. */
  versusHigh: boolean;
}

type Count = number | null;

/**
 * 대상 공고들의 공고 전체 열을 한 줄로 합친다. 노출, 조회, 지원하기 클릭은 더한다. 서로 다른 사람 수(도달, 조회한 사람)와
 * 평균 빈도는 공고가 여럿이면 같은 사람이 겹쳐 더할 수 없어 null 이다. 대상이 없으면 모두 null 이다. 한 공고라도 값이
 * null 이면 합도 null 이다.
 */
export function totalColumn(targets: AdReport['targets']) {
  const one = targets.length === 1 ? targets[0]!.total : null;
  const add = (pick: (total: AdReport['targets'][number]['total']) => Count | undefined): Count =>
    targets.length === 0
      ? null
      : targets.reduce<Count>((acc, target) => {
          const value = pick(target.total) ?? null;
          return acc == null || value == null ? null : acc + value;
        }, 0);
  return {
    impressions: add((total) => total.impressions),
    reach: one ? (one.reach ?? null) : null,
    avgFrequency: one ? (one.avgFrequency ?? null) : null,
    views: add((total) => total.views),
    uniqueVisitors: one ? one.uniqueVisitors : null,
    ctaClicks: add((total) => total.ctaClicks),
  };
}

const countText = (value: Count, unit = '') =>
  value == null ? '-' : `${formatCount(value)}${unit}`;

/**
 * 비교 표(01 성과)의 줄. 공고 전체와 광고 구좌가 같은 식을 쓴다: 조회율 = 조회 ÷ 노출, 지원 전환율 = 지원하기 클릭 ÷ 조회.
 * 응답의 `summary.ctaClickRate` 는 방문자 단위라 쓰지 않는다. 광고 클릭은 광고 구좌에만 있는 지표라 공고 전체는 `-` 다.
 *
 * 공고 전체 대비 칸: 개수는 광고 구좌가 공고 전체에서 차지하는 비중, 비율은 차이(%p), 평균 빈도와 광고 클릭은 `-` 다.
 * 배너 상품은 배너 노출이 공고 전체 노출에 들어가지 않아 비교할 수 없으므로 이 칸 전체가 `-` 다. 광고 구좌가 공고
 * 전체보다 크게 나오는 개수도 틀린 값이라 `-` 로 비운다.
 */
export function comparisonRows(report: AdReport, banner: boolean): ComparisonRow[] {
  const { summary, audience } = report;
  const total = totalColumn(report.targets);
  const slot = {
    impressions: summary.impressions as Count,
    reach: audience.reach,
    avgFrequency: audience.avgFrequency,
    adClicks: summary.adClicks as Count,
    views: summary.views as Count,
    uniqueVisitors: summary.uniqueVisitors as Count,
    ctaClicks: summary.ctaClicks as Count,
  };
  const rates = {
    totalView: total.impressions == null ? null : ratio(total.views ?? 0, total.impressions),
    slotView: ratio(summary.views, summary.impressions),
    totalCta: total.views == null ? null : ratio(total.ctaClicks ?? 0, total.views),
    slotCta: ratio(summary.ctaClicks, summary.views),
  };

  const share = (slotValue: Count, totalValue: Count): string => {
    if (banner || slotValue == null || totalValue == null || totalValue <= 0) return '-';
    if (slotValue > totalValue) return '-';
    return `공고 전체의 ${((slotValue / totalValue) * 100).toFixed(1)}%`;
  };
  /** 차이(%p). 소수 첫째 자리로 맞춘 값으로 부호를 정한다. */
  const diff = (slotRate: number | null, totalRate: number | null) => {
    if (banner || slotRate == null || totalRate == null) return { text: '-', high: false };
    const points = Math.round((slotRate - totalRate) * 1000) / 10;
    const text = points > 0 ? `+${points.toFixed(1)}%p` : `${points.toFixed(1)}%p`;
    return { text: points === 0 ? '0.0%p' : text, high: points > 0 };
  };
  const frequency = (value: Count) => (value == null ? '-' : `${value.toFixed(1)}회`);

  const viewDiff = diff(rates.slotView, rates.totalView);
  const ctaDiff = diff(rates.slotCta, rates.totalCta);
  const unit = banner ? '배너' : '광고 카드';
  const row = (
    key: string,
    label: string,
    sub: string,
    totalText: string,
    slotText: string,
    versus: { text: string; high?: boolean },
    kpi = false,
  ): ComparisonRow => ({
    key,
    label,
    sub,
    total: totalText,
    slot: slotText,
    versus: versus.text,
    kpi,
    versusHigh: versus.high ?? false,
  });
  return [
    row(
      'impressions',
      '노출',
      '화면에 보인 횟수',
      countText(total.impressions),
      countText(slot.impressions),
      { text: share(slot.impressions, total.impressions) },
    ),
    row(
      'reach',
      '도달',
      '본 서로 다른 사람 수',
      countText(total.reach, '명'),
      countText(slot.reach, '명'),
      { text: share(slot.reach, total.reach) },
    ),
    row(
      'avgFrequency',
      '평균 빈도',
      '노출 ÷ 도달',
      frequency(total.avgFrequency),
      frequency(slot.avgFrequency),
      { text: '-' },
    ),
    row('adClicks', '광고 클릭', `${unit}를 누른 횟수`, '-', countText(slot.adClicks), {
      text: '-',
    }),
    row('views', '조회', '공고를 연 횟수', countText(total.views), countText(slot.views), {
      text: share(slot.views, total.views),
    }),
    row(
      'uniqueVisitors',
      '조회한 사람',
      '공고를 연 서로 다른 사람',
      countText(total.uniqueVisitors, '명'),
      countText(slot.uniqueVisitors, '명'),
      { text: share(slot.uniqueVisitors, total.uniqueVisitors) },
    ),
    row(
      'viewRate',
      '조회율',
      '조회 ÷ 노출',
      formatRate(rates.totalView),
      formatRate(rates.slotView),
      { text: viewDiff.text },
    ),
    row(
      'ctaClicks',
      '지원하기 클릭',
      '지원 버튼을 누른 횟수',
      countText(total.ctaClicks),
      countText(slot.ctaClicks),
      { text: share(slot.ctaClicks, total.ctaClicks) },
    ),
    row(
      'ctaRate',
      '지원 전환율 · KPI',
      '지원하기 클릭 ÷ 조회',
      formatRate(rates.totalCta),
      formatRate(rates.slotCta),
      { text: ctaDiff.text, high: ctaDiff.high },
      true,
    ),
  ];
}

export interface SourceRow {
  key: string;
  label: string;
  views: string;
  ctaClicks: string;
  applyRate: string;
  /** 마지막 합계 줄. */
  total: boolean;
}

/**
 * 유입 경로별 표의 줄(`ad_report_source_breakdown` 플래그가 켜졌을 때). 대상 공고가 여럿이면 경로마다 합친다. 마지막 줄은
 * 경로별 값을 더한 것이 아니라 01 성과의 공고 전체 열 값을 그대로 적어 두 곳이 어긋나면 눈에 띄게 한다. 지원 전환율은
 * 01 성과와 같은 식(지원하기 클릭 ÷ 조회)이다. 대상 공고가 없으면 빈 배열이다.
 */
export function sourceRows(
  report: AdReport,
  slotSource: 'AD_CARD' | 'BANNER',
  label: (source: string) => string,
): SourceRow[] {
  if (report.targets.length === 0) return [];
  const order = report.targets[0]!.bySource.map((item) => item.source);
  const rate = (clicks: Count, views: Count) =>
    clicks == null || views == null ? '-' : formatRate(ratio(clicks, views));
  const rows: SourceRow[] = order.map((source) => {
    const items = report.targets.flatMap((target) =>
      target.bySource.filter((item) => item.source === source),
    );
    const views = items.reduce((sum, item) => sum + item.views, 0);
    const clicks = items.reduce((sum, item) => sum + item.ctaClicks, 0);
    return {
      key: source,
      label: source === slotSource ? `${label(source)} (광고 구좌)` : label(source),
      views: formatCount(views),
      ctaClicks: formatCount(clicks),
      applyRate: rate(clicks, views),
      total: false,
    };
  });
  const total = totalColumn(report.targets);
  return [
    ...rows,
    {
      key: 'total',
      label: '합계 = 공고 전체',
      views: countText(total.views),
      ctaClicks: countText(total.ctaClicks),
      applyRate: rate(total.ctaClicks, total.views),
      total: true,
    },
  ];
}
