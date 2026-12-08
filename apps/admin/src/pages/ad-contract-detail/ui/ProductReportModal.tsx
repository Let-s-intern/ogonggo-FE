import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Callout, DataTable, Input, Modal, type DataTableColumn } from '@ogonggo/ui';
import { enumLabel, type AdminAdvertisementContractDetailResponse } from '@ogonggo/api/src/admin';
import {
  downloadReportCsv,
  reportProductsOf,
  useContractReport,
  type ContractProductReport,
  type ReportRange,
  type ReportableContractProduct,
} from '@/entities/advertisement-contract/api/useContractReport';
import { useFeatureFlags } from '@/entities/feature-flag/api/useFeatureFlags';
import { advertisementErrorMessage } from '@/shared/api/advertisementErrors';
import { exportPdf } from '@/shared/lib/exportPdf';
import { EChart } from '@/shared/ui/EChart';
import {
  SOURCE_LABELS,
  clickLabelOf,
  costEfficiency,
  dailyChartOption,
  formatCount,
  formatDate,
  formatDateRange,
  formatPercent,
  formatRate,
  formatSeconds,
  isBannerReport,
  isBeforeCollection,
  jobFieldChartOption,
  rateLabelOf,
  ratioOf,
  scrollFunnelOption,
  showsDetail,
  scrollStepLabel,
  scrollStepValue,
  statusCounts,
  todayKst,
} from '../lib/reportFormat';
import { sourceRowsOf, type SourceRow } from '../lib/reportComparison';
import { Tile } from './reportParts';
import { ReportComparison } from './ReportComparison';
import { ReportDropdown } from './ReportDropdown';
import { ReportHeaderCard } from './ReportHeaderCard';
import { ReportInsightsEditor } from './ReportInsightsEditor';
import { ReportSettingsCard } from './ReportSettingsCard';

type Daily = ContractProductReport['daily'][number];
type Exposure = ContractProductReport['exposures'][number];

const UNAVAILABLE_MESSAGES: Record<string, string> = {
  NO_PERIOD:
    '게시 기간이 없는 상품이라 리포트를 열 수 없습니다. 기간을 넣어 상품을 다시 붙이면 열립니다.',
  NOT_EXPOSABLE:
    '인스타그램·카카오 채널 상품은 오공고가 숫자를 모으지 않아 리포트가 없습니다(집계 대상 아님).',
};

/** 리포트 머리의 상품 설명: 기간과 진행 상태. */
function productPeriodLabel(product: ReportableContractProduct): string {
  if (product.reportUnavailableReason === 'NOT_EXPOSABLE') return '집계 대상 아님';
  if (!product.startDate || !product.endDate) return '기간 미정';
  const today = todayKst();
  const state = today < product.startDate ? '예정' : today > product.endDate ? '끝남' : '진행 중';
  return `${formatDateRange(product.startDate, product.endDate)} · ${state}`;
}

/** 상품 표의 `리포트` 칸 문구. 열 수 없는 상품은 이유를 짧게. */
export function reportCellLabel(product: ReportableContractProduct): string {
  if (product.reportAvailable) return '리포트 보기';
  return product.reportUnavailableReason === 'NOT_EXPOSABLE' ? '집계 대상 아님' : '기간 미정';
}

/** 리포트를 열 수 없는 상품의 이유. 상품 표의 행 안내와 모달이 같이 쓴다. */
export function unavailableMessage(product: ReportableContractProduct): string {
  return UNAVAILABLE_MESSAGES[product.reportUnavailableReason ?? 'NO_PERIOD'] ?? '';
}

/**
 * 계약 상품 하나의 성과 리포트 모달(PRD 6.6·6.7, 2026-11-19 사용자: 어드민 상세·설정은 쿼리 파라미터가 있는 넓은 모달). 계약
 * 상세의 상품 표에서 상품을 누르면 `?product=` 로 열린다. 비즈니스 앱과 같은 구성 — 기간 좁히기 → 상품 몫 요약 → 날짜별 추이 →
 * 광고물별 → 광고할 공고 전체 숫자 → 지표 정의.
 *
 * 주소로 리포트 없는 상품을 바로 열면 이유만 안내한다. PDF 는 통계 화면과 같은 방식(모달 본문을 그림으로 떠서 A4 로 나눔),
 * CSV 는 서버의 `report.csv` 를 그대로 받는다.
 */
export function ProductReportModal({
  contract,
  contractProductId,
  onClose,
}: {
  contract: AdminAdvertisementContractDetailResponse;
  contractProductId: number;
  onClose: () => void;
}) {
  const product = reportProductsOf(contract).find(
    (item) => item.contractProductId === contractProductId,
  );
  return (
    <Modal
      open
      title={product ? `${product.productName} 리포트` : '상품 리포트'}
      description={product && !product.reportAvailable ? productPeriodLabel(product) : undefined}
      onClose={onClose}
      className="w-[min(72rem,calc(100vw-var(--assistant-width)-2rem))]"
    >
      {!product ? (
        <Callout tone="info">이 계약에 없는 상품입니다. 이미 뺐을 수 있어요.</Callout>
      ) : product.reportAvailable ? (
        <ProductReport key={product.contractProductId} contract={contract} product={product} />
      ) : (
        <Callout tone="info">{unavailableMessage(product)}</Callout>
      )}
    </Modal>
  );
}

function ProductReport({
  contract,
  product,
}: {
  contract: AdminAdvertisementContractDetailResponse;
  product: ReportableContractProduct;
}) {
  const [range, setRange] = useState<ReportRange>({ from: '', to: '' });
  const {
    data: report,
    isPending,
    isError,
    error,
    isFetching,
  } = useContractReport(contract.id, product.contractProductId, range);
  const rootRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const chartOption = useMemo(() => (report ? dailyChartOption(report) : null), [report]);
  const rangeInvalid = Boolean(range.from && range.to && range.from > range.to);
  // 고를 수 있는 기간은 운영자가 정한 집계 기간(LC-3711)이고 없으면 상품 기간이다. 서버도 이 기간으로 자른다.
  const periodStart = report?.settings.reportStartDate ?? product.startDate ?? undefined;
  const periodEnd = report?.settings.reportEndDate ?? product.endDate ?? undefined;

  const fileBase = report
    ? `오공고-리포트-${contract.companyName}-${product.productName}-${report.from}_${report.to}`
    : '';

  const run = async (kind: 'pdf' | 'csv') => {
    if (!report) return;
    setExporting(kind);
    setExportError(null);
    try {
      if (kind === 'pdf') {
        if (rootRef.current) await exportPdf(rootRef.current, `${fileBase}.pdf`);
      } else {
        await downloadReportCsv(contract.id, product.contractProductId, range, `${fileBase}.csv`);
      }
    } catch (failure) {
      setExportError(advertisementErrorMessage(failure, '파일을 만들지 못했습니다.'));
    } finally {
      setExporting(null);
    }
  };

  // 줄바꿈 규칙(시안): 한글이 단어 한가운데서 끊기지 않게 하고(`break-keep`), 표의 머리와 칸은 한 줄로 둔다. 표가 좁은 화면보다
  // 넓으면 표 상자가 가로로 민다. 폭은 비즈니스 리포트 본문(1040px)과 같게 맞추고, 모달이 그보다 넓으면 가운데에 둔다.
  return (
    <div className="mx-auto flex w-full max-w-[65rem] flex-col gap-6 break-keep wrap-break-word [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
      {/* 기간 입력과 내려받기 도구는 PDF 에 넣지 않으므로 그림으로 뜨는 영역(`rootRef`) 밖에 둔다. */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-gray-200 px-5 py-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gray-700">
            리포트 시작일
            <Input
              type="date"
              value={range.from || report?.from || ''}
              min={periodStart}
              max={periodEnd}
              onChange={(event) =>
                setRange((current) => ({ ...current, from: event.target.value }))
              }
              className="h-10 w-40 px-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gray-700">
            리포트 종료일
            <Input
              type="date"
              value={range.to || report?.to || ''}
              min={periodStart}
              max={periodEnd}
              onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))}
              className="h-10 w-40 px-2 text-sm"
            />
          </label>
          <Button
            size="sm"
            variant="secondary"
            disabled={!range.from && !range.to}
            onClick={() => setRange({ from: '', to: '' })}
          >
            집계 기간 전체
          </Button>
          <span className="mb-2.5 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-800">
            어드민 전용
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!report || isFetching || exporting !== null}
            onClick={() => void run('csv')}
          >
            {exporting === 'csv' ? 'CSV 받는 중' : 'CSV로 내려받기'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!report || isFetching || exporting !== null}
            onClick={() => void run('pdf')}
          >
            {exporting === 'pdf' ? 'PDF 만드는 중' : 'PDF로 저장하기'}
          </Button>
        </div>
      </div>
      <div ref={rootRef} className="flex flex-col gap-6 bg-white">
        {rangeInvalid ? (
          <Callout tone="error">시작일은 종료일과 같거나 앞서야 해요.</Callout>
        ) : null}
        {exportError ? <Callout tone="error">{exportError}</Callout> : null}

        {isError ? (
          <Callout tone="error">
            {advertisementErrorMessage(error, '리포트를 불러오지 못했습니다.')}
          </Callout>
        ) : isPending || !report ? (
          <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
        ) : (
          <ReportBody
            contractId={contract.id}
            companyName={contract.companyName}
            report={report}
            chartOption={chartOption}
          />
        )}
      </div>
    </div>
  );
}

/** 02 ~ 04 는 광고 구좌 기준만 보인다. 어떤 숫자인지 블록 머리에 알약과 한 줄로 적는다. */
function ScopeLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
        광고 구좌
      </span>
      <span className="text-[13px] text-gray-500">{children}</span>
    </div>
  );
}

function Section({
  title,
  pill,
  note,
  children,
}: {
  title: string;
  /** 제목 옆의 파란 알약. */
  pill?: string;
  /** 제목 아래 한두 줄 설명. */
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4" data-pdf-block>
      <div>
        <h3 className="flex flex-wrap items-center gap-2 text-balance text-[15px] font-bold text-gray-900">
          {title}
          {pill ? (
            <span className="rounded-full bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
              {pill}
            </span>
          ) : null}
        </h3>
        {note ? (
          <p className="mt-1.5 text-pretty text-[13px] leading-relaxed text-gray-500">{note}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

const COST_FLAG = 'ad_report_cost_efficiency';
const SOURCE_FLAG = 'ad_report_source_breakdown';
const ADMIN_ONLY_FLAG_OFF = '어드민 전용 · 기능 플래그가 꺼져 비즈니스에는 비노출';

function ReportBody({
  contractId,
  companyName,
  report,
  chartOption,
}: {
  contractId: number;
  companyName: string;
  report: ContractProductReport;
  chartOption: ReturnType<typeof dailyChartOption> | null;
}) {
  const { summary } = report;
  const banner = isBannerReport(report);
  const cost = costEfficiency(report);
  /*
   * 비용 효율과 유입 경로별 표는 플래그와 상관없이 어드민에 있다. 운영자는 숨긴 상태에서도 값을 보고 다시 켤지 정해야 한다(PRD
   * D2). 플래그가 꺼져 있으면 접힌 드롭다운과 `비즈니스에는 비노출` 표시, 켜져 있으면 펼쳐서 보인다(비즈니스 리포트도 같이 보이므로
   * 표시가 없다). 플래그를 읽는 중이거나 읽지 못했으면 켜졌는지 모르므로 접어 두고 표시도 하지 않는다. 목록에 없는 key 는
   * 꺼짐으로 본다.
   */
  const { data: featureFlags } = useFeatureFlags();
  const flagOn = (key: string) => featureFlags?.find((flag) => flag.key === key)?.enabled === true;
  const costOpen = flagOn(COST_FLAG);
  const sourceOpen = flagOn(SOURCE_FLAG);
  const costHiddenFromBusiness = featureFlags !== undefined && !costOpen;
  const sourceHiddenFromBusiness = featureFlags !== undefined && !sourceOpen;
  const detail = showsDetail(report);
  // 배너는 상세 페이지가 아니라 스크롤·체류를 보이지 않는다(광고할 공고 표 포함, API 계약 5절).
  const scrolls = !banner;

  const clickLabel = clickLabelOf(report);
  // 집계 전 날짜는 숫자 대신 `집계 전`, 아니면 값을 그린다.
  const dailyCell = (row: Daily, value: () => string) =>
    isBeforeCollection(report, row.date) ? <span className="text-gray-400">집계 전</span> : value();
  const dailyColumns: DataTableColumn<Daily>[] = [
    { key: 'date', header: '날짜', width: 'w-32', render: (row) => formatDate(row.date) },
    {
      key: 'impressions',
      header: '노출',
      align: 'right',
      render: (row) => dailyCell(row, () => formatCount(row.impressions)),
    },
    {
      key: 'reach',
      header: '도달',
      align: 'right',
      // 그날 본 서로 다른 사람 수. 원본 보관 기간보다 앞날은 센 값이 없어 null 이다.
      render: (row) => dailyCell(row, () => (row.reach == null ? '-' : formatCount(row.reach))),
    },
    {
      key: 'adClicks',
      header: banner ? '클릭' : '광고 클릭',
      align: 'right',
      render: (row) => dailyCell(row, () => formatCount(row.adClicks)),
    },
    // 배너는 조회가 아니라 클릭이라 클릭률을 보이고, 광고 카드는 조회와 조회율(조회 ÷ 노출)을 보인다.
    ...(banner
      ? ([
          {
            key: 'adClickRate',
            header: '클릭률',
            align: 'right',
            render: (row) =>
              dailyCell(row, () => formatRate(ratioOf(row.adClicks, row.impressions))),
          },
        ] satisfies DataTableColumn<Daily>[])
      : []),
    ...(detail
      ? ([
          {
            key: 'views',
            header: '조회',
            align: 'right',
            render: (row) => dailyCell(row, () => formatCount(row.views)),
          },
          {
            key: 'viewRate',
            header: '조회율',
            align: 'right',
            render: (row) => dailyCell(row, () => formatRate(ratioOf(row.views, row.impressions))),
          },
          {
            key: 'ctaClicks',
            header: '지원하기 클릭',
            align: 'right',
            render: (row) => dailyCell(row, () => formatCount(row.ctaClicks)),
          },
          {
            key: 'applyRate',
            header: '지원 전환율',
            align: 'right',
            render: (row) => dailyCell(row, () => formatRate(ratioOf(row.ctaClicks, row.views))),
          },
        ] satisfies DataTableColumn<Daily>[])
      : []),
  ];

  const exposureColumns: DataTableColumn<Exposure>[] = [
    { key: 'name', header: '광고물', render: (row) => row.name },
    {
      key: 'impressions',
      header: '노출',
      align: 'right',
      render: (row) => formatCount(row.impressions),
    },
    {
      key: 'adClicks',
      header: clickLabel,
      align: 'right',
      render: (row) => formatCount(row.adClicks),
    },
    {
      key: 'adClickRate',
      header: rateLabelOf(clickLabel),
      align: 'right',
      render: (row) => formatRate(row.adClickRate),
    },
  ];

  const sourceColumns: DataTableColumn<SourceRow>[] = [
    { key: 'label', header: '유입 경로', render: (row) => row.label },
    { key: 'views', header: '조회', align: 'right', render: (row) => formatCount(row.views) },
    {
      key: 'ctaClicks',
      header: '지원하기 클릭',
      align: 'right',
      render: (row) => formatCount(row.ctaClicks),
    },
    {
      key: 'applyRate',
      header: '지원 전환율',
      align: 'right',
      render: (row) => formatRate(row.applyRate),
    },
  ];
  const sourceRows = sourceRowsOf(report, SOURCE_LABELS);

  return (
    <div className="flex flex-col gap-12">
      <ReportHeaderCard companyName={companyName} report={report} />

      <Section
        title="01 · 성과 — 공고 전체와 광고 구좌"
        pill="KPI 지원 전환율"
        note="공고 전체는 모든 경로를 합친 숫자, 광고 구좌는 이 상품의 광고 카드로 들어온 것만이에요. 같은 지표를 같은 식으로 셌어요."
      >
        <ReportComparison report={report} />
        {/* 소재가 하나면 요약과 같은 숫자라 표를 두지 않는다(API 계약 5절). */}
        {report.exposures.length >= 2 ? (
          <>
            <p className="pt-2 text-xs text-gray-500">광고물별 성과</p>
            <DataTable
              columns={exposureColumns}
              rows={report.exposures}
              rowKey={(row) => row.exposureId}
            />
          </>
        ) : report.exposures.length === 0 ? (
          <p className="text-sm text-gray-500">
            이 상품에 걸린 광고물이 없습니다. 노출을 걸면 숫자가 쌓입니다.
          </p>
        ) : null}
      </Section>

      {scrolls && summary.scrollFunnel ? (
        <Section title="02 · 공고 몰입도 — 공고를 연 사람 기준">
          <ScopeLine>광고 카드로 공고를 연 사람</ScopeLine>
          <ScrollFunnel report={report} steps={summary.scrollFunnel} />
        </Section>
      ) : null}

      <Section title="03 · 타깃 적합도 — 로그인한 회원만 집계">
        <ScopeLine>{banner ? '배너를 누른 회원' : '광고 카드로 공고를 연 회원'}</ScopeLine>
        <JobFieldBreakdown report={report} detail={detail} />
        <AudienceFit report={report} />
      </Section>

      <Section title="04 · 날짜별 추이">
        <ScopeLine>
          {banner ? '배너' : '광고 카드'} 기준 · 왼쪽 눈금은 노출, 오른쪽 눈금은{' '}
          {detail ? (banner ? '클릭과 지원하기 클릭' : '조회와 지원하기 클릭') : '클릭'}
        </ScopeLine>
        {chartOption ? <EChart option={chartOption} height={280} /> : null}
        <DataTable
          columns={dailyColumns}
          rows={report.daily}
          rowKey={(row) => row.date}
          emptyMessage="기간 안에 날짜가 없습니다."
        />
      </Section>

      <Section title="05 · 인사이트와 다음 제안 — 비즈니스 리포트에 보내는 글">
        <ReportInsightsEditor
          key={JSON.stringify(report.insights ?? [])}
          contractId={contractId}
          report={report}
        />
      </Section>

      {cost ? (
        <ReportDropdown
          title="06 · 비용 효율"
          adminOnly={costHiddenFromBusiness ? ADMIN_ONLY_FLAG_OFF : undefined}
          open={costOpen}
        >
          <p className="text-pretty text-[13px] leading-relaxed text-gray-500">
            {cost.prorated
              ? `광고비는 상품 정가 ${formatCount(report.product.price)}원 중 게시 ${cost.prorated[1]}일 가운데 ${cost.prorated[0]}일치 ${formatCount(Math.round(cost.cost))}원이고, 무료 혜택도 정가로 환산해요.`
              : `광고비는 상품 정가 ${formatCount(Math.round(cost.cost))}원이고, 무료 혜택도 정가로 환산해요.`}{' '}
            광고 구좌 숫자 기준이에요.
            {costHiddenFromBusiness
              ? ' 기능 플래그를 켜면 이 접힘이 풀리고 같은 내용이 비즈니스 리포트에도 보여요.'
              : ''}
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
            {cost.items.map((item) => (
              <Tile key={item.label} label={item.label} value={item.value} hint={item.hint} />
            ))}
          </div>
        </ReportDropdown>
      ) : (
        <p className="text-sm text-gray-500" data-pdf-block>
          06 · 비용 효율:{' '}
          {report.product.price === 0
            ? '정가가 0원(무료)인 상품이라 비즈니스 리포트에도 보이지 않습니다.'
            : '정가가 없는 견적 문의 상품이라 비즈니스 리포트에도 보이지 않습니다.'}
        </p>
      )}

      <ReportDropdown
        title="유입 경로별 조회와 지원하기 클릭"
        adminOnly={sourceHiddenFromBusiness ? ADMIN_ONLY_FLAG_OFF : undefined}
        open={sourceOpen}
      >
        <p className="text-pretty text-[13px] leading-relaxed text-gray-500">
          {sourceHiddenFromBusiness
            ? '기능 플래그를 켜기 전에는 비즈니스 리포트에 나가지 않아요. '
            : ''}
          경로별 합계가 01 성과의 공고 전체 숫자와 같아요.
        </p>
        {sourceRows.length > 0 ? (
          <DataTable
            columns={sourceColumns}
            rows={sourceRows}
            rowKey={(row) => row.key}
            rowClassName={(row) => (row.total ? 'bg-gray-50 font-bold' : undefined)}
          />
        ) : (
          <p className="text-sm text-gray-500">연결한 광고할 공고가 없습니다.</p>
        )}
      </ReportDropdown>

      <ReportDropdown title="지표는 이렇게 셌어요">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-x-8 gap-y-3.5 text-sm leading-relaxed">
          {definitionsFor(banner).map(([term, description]) => (
            <div key={term}>
              <dt className="font-bold text-gray-900">{term}</dt>
              <dd className="mt-0.5 text-gray-500">{description}</dd>
            </div>
          ))}
        </dl>
      </ReportDropdown>

      <ReportSettingsCard
        key={report.product.contractProductId}
        contractId={contractId}
        report={report}
      />
    </div>
  );
}

/**
 * 스크롤 깊이 깔때기(2026-11-19 사용자 요청, API 계약 3절 `scrollFunnel`). 단계마다 몇 명이 거기까지 내렸는지 보인다.
 * 평균은 옆에 작게 둔다. 그래프 옆에 같은 숫자를 글로도 적어 PDF·복사에서 읽힌다.
 */
function ScrollFunnel({
  report,
  steps,
}: {
  report: ContractProductReport;
  steps: NonNullable<ContractProductReport['summary']['scrollFunnel']>;
}) {
  const option = useMemo(() => scrollFunnelOption(steps), [steps]);
  if (steps.length === 0 || steps[0]?.visitors === 0) {
    return <p className="text-sm text-gray-500">아직 공고를 연 사람이 없어요.</p>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
      <EChart option={option} height={240} />
      <div className="flex flex-col gap-2 text-sm">
        <ol className="flex flex-col gap-1.5">
          {steps.map((step) => (
            <li key={step.threshold} className="flex justify-between gap-3">
              <span className="text-gray-600">{scrollStepLabel(step)}</span>
              <span className="font-medium text-gray-900 [font-variant-numeric:tabular-nums]">
                {scrollStepValue(step)}
              </span>
            </li>
          ))}
        </ol>
        <p className="border-t border-gray-100 pt-2 text-xs text-gray-500">
          평균 스크롤 깊이 {formatPercent(report.summary.avgScrollPercent)} · 평균 체류{' '}
          {formatSeconds(report.summary.avgDurationSeconds)}
        </p>
      </div>
    </div>
  );
}

type JobFieldRow = ContractProductReport['byJobField'][number];

/** 타깃 직무 일치율, 로그인 회원 비중, 신분·학년. 공고를 연 로그인 회원만 센다. */
function AudienceFit({ report }: { report: ContractProductReport }) {
  const { targetMatch, targetJobFields, byGrade } = report.audience;
  const { summary } = report;
  if (targetMatch.members === 0 && byGrade.length === 0) return null;
  const status = statusCounts(byGrade);
  const grades = byGrade.filter((row) => row.grade != null && row.memberUniqueVisitors > 0);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Tile
        label="타깃 직무 일치율"
        value={formatRate(targetMatch.rate)}
        hint={
          targetJobFields.length === 0
            ? '타깃 직군이 없어 계산하지 않아요.'
            : `${targetJobFields.map((field) => enumLabel('JobField', field)).join(', ')}을 하나라도 희망하는 회원 ${formatCount(targetMatch.matchedMembers)}명 ÷ 공고를 연 회원 ${formatCount(targetMatch.members)}명`
        }
      />
      <Tile
        label="로그인 회원 비중"
        value={`${formatCount(summary.memberUniqueVisitors)}명 / ${formatCount(summary.uniqueVisitors)}명`}
        hint="광고로 공고를 연 사람 중 회원"
      />
      <Tile
        label="신분 · 학년"
        value={`재학 ${formatCount(status.studying)} · 졸업 ${formatCount(status.graduated)}${status.unset > 0 ? ` · 미설정 ${formatCount(status.unset)}` : ''}`}
        hint={
          grades.length > 0
            ? grades
                .map((row) => `${row.label} ${formatCount(row.memberUniqueVisitors)}명`)
                .join(' · ')
            : undefined
        }
      />
    </div>
  );
}

/**
 * 희망 직무별 나눔(API 계약 6.1). 가로 막대와 표. 로그인 회원만 세므로 안내를 함께 둔다. 상세 숫자가 없는 배너는 막대를 광고
 * 클릭 회원으로 그리고 상세 칸을 뺀다.
 */
function JobFieldBreakdown({ report, detail }: { report: ContractProductReport; detail: boolean }) {
  const rows = report.byJobField;
  const metric = detail ? 'memberUniqueVisitors' : 'adClickMembers';
  const option = useMemo(() => jobFieldChartOption(rows, metric), [rows, metric]);
  if (rows.length === 0) {
    return <p className="text-sm text-gray-500">기간 안에 로그인 회원의 기록이 없습니다.</p>;
  }
  const columns: DataTableColumn<JobFieldRow>[] = [
    { key: 'label', header: '희망 직무', render: (row) => row.label },
    ...(detail
      ? ([
          {
            key: 'memberUniqueVisitors',
            header: '순 방문 회원',
            align: 'right',
            render: (row) => formatCount(row.memberUniqueVisitors),
          },
          {
            key: 'memberViews',
            header: '회원 조회',
            align: 'right',
            render: (row) => formatCount(row.memberViews),
          },
          {
            key: 'ctaUniqueMembers',
            header: '지원하기 클릭 회원',
            align: 'right',
            render: (row) => formatCount(row.ctaUniqueMembers),
          },
        ] satisfies DataTableColumn<JobFieldRow>[])
      : []),
    // 상세 숫자가 있으면 광고 클릭 회원 열은 뺀다(PRD 5.1). 상세 숫자가 없는 배너는 이 열이 유일한 숫자라 남긴다.
    ...(detail
      ? []
      : ([
          {
            key: 'adClickMembers',
            header: '광고 클릭 회원',
            align: 'right',
            render: (row) => formatCount(row.adClickMembers),
          },
        ] satisfies DataTableColumn<JobFieldRow>[])),
  ];
  return (
    <>
      <p className="text-xs text-gray-500">
        희망 직무가 여럿인 회원은 직무마다 한 번씩 세서 합이 회원 수보다 클 수 있어요. 막대는{' '}
        {detail ? '순 방문 회원' : '광고 클릭 회원'} 수입니다.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <EChart option={option} height={Math.max(160, rows.length * 34)} />
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.jobField ?? 'NONE'} />
      </div>
    </>
  );
}

/** PRD 5장 지표 정의를 화면 말로 옮긴 것. 화면에 있는 지표만 보인다(`definitionsFor`). */
type Definition = [term: string, description: string, shownWhen: 'all' | 'detail' | 'scroll'];

const DEFINITIONS: Definition[] = [
  ['노출', '배너·광고 카드가 화면에 절반 이상, 1초 넘게 보인 횟수', 'all'],
  [
    '도달',
    '기간 동안 광고를 본 서로 다른 사람 수(회원, 비회원은 익명 방문자 id). 원본 보관 기간(365일)보다 앞이면 센 값이 없다. 날짜별 표는 그날 본 서로 다른 사람 수',
    'all',
  ],
  ['평균 빈도', '노출 ÷ 도달. 한 사람이 같은 광고를 평균 몇 번 봤는지', 'all'],
  [
    '광고 클릭',
    '광고 카드(배너는 배너)를 누른 횟수. 광고 구좌에만 있는 지표라 공고 전체는 대시다',
    'all',
  ],
  ['조회', '공고를 연 횟수. 광고 구좌는 광고 카드를 눌러 연 것만 센다', 'all'],
  ['조회한 사람', '공고를 연 서로 다른 사람 수. 광고 구좌는 광고를 눌러 연 사람', 'all'],
  ['조회율', '조회 ÷ 노출. 공고 전체와 광고 구좌가 같은 식', 'all'],
  ['지원 전환율 (KPI)', '지원하기 클릭 ÷ 조회. 공고 전체와 광고 구좌가 같은 식', 'detail'],
  [
    '지원하기 클릭',
    '공고의 지원하기·신청하기 버튼을 누른 횟수. 이후 외부 지원 페이지의 실제 제출 여부는 알 수 없다',
    'detail',
  ],
  [
    '스크롤 깊이',
    '공고를 연 사람이 25·50·75·100%까지 내렸는지. 방문자마다 가장 깊이 내린 값으로 센다',
    'scroll',
  ],
  ['평균 체류', '공고를 열고 떠날 때까지 화면이 보인 시간의 평균', 'scroll'],
  [
    '희망 직무',
    '로그인한 회원만 회원의 희망 직무로 나눈다. 직무가 여럿인 회원은 직무마다 한 번씩 세서 합이 회원 수보다 클 수 있다',
    'all',
  ],
  [
    '타깃 직무 일치율',
    '공고를 연 로그인 회원 중 희망 직무의 직군이 광고 공고의 직군(노출의 직군 탭 포함)과 겹치는 회원 비율',
    'all',
  ],
  [
    '신분 · 학년',
    '공고를 연 로그인 회원의 프로필 학년. 1~4학년·5학년 이상은 재학, 졸업생은 졸업으로 묶는다. 졸업 예정은 따로 받지 않는다',
    'all',
  ],
  ['비용 효율', '광고비(상품 정가)를 노출, 조회, 지원하기 클릭 수로 나눈 값', 'all'],
  [
    '광고 구좌',
    '이 상품의 노출(배너·광고 카드)로 들어온 것만 센다. 겹치는 상품끼리 중복으로 세지 않는다',
    'all',
  ],
  [
    '공고 전체',
    '연결한 공고의 모든 유입(일반 목록·검색·외부 링크·광고 카드 포함)을 합친다. 노출은 광고 노출과 일반 자리 노출의 합이고, 대상 공고가 없는 배너 노출은 넣지 않는다. 대상 공고가 여럿이면 서로 다른 사람 수는 합치지 않는다',
    'all',
  ],
  [
    '공고 게시 기간',
    '공고가 오공고에 올라 있는 기간. 채용공고는 사용자에게 보인 날부터 마감한 날(상시 채용은 진행 중), 부트캠프는 공개 기간. 광고 게시 기간과 다를 수 있다',
    'all',
  ],
];

/**
 * 상품 종류에 맞는 정의만. 광고할 공고 표가 상세 조회·CTA 를 늘 보이므로 상세 정의는 배너에도 남긴다. 스크롤·체류는 광고 카드만.
 */
function definitionsFor(banner: boolean): [string, string][] {
  return DEFINITIONS.filter(([, , shownWhen]) => shownWhen !== 'scroll' || !banner).map(
    ([term, description]) => [term, description],
  );
}
