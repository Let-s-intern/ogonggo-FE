import { useState } from 'react';
import { Button, Callout, Input, Toggle } from '@ogonggo/ui';
import type { AdminAdvertisementReportSettingsResponse } from '@ogonggo/api/src/admin';
import type { ContractProductReport } from '@/entities/advertisement-contract/api/useContractReport';
import { useSaveReportSettings } from '@/entities/advertisement-contract/api/useSaveReportSettings';
import { useFeatureFlags } from '@/entities/feature-flag/api/useFeatureFlags';
import { advertisementErrorMessage } from '@/shared/api/advertisementErrors';

/** 현재 상태를 글로만 보이는 전역 기능 플래그. 켜고 끄는 곳은 기능 플래그 화면이다. */
const FLAG_LABELS = [
  ['ad_report_cost_efficiency', '비용 효율 섹션'],
  ['ad_report_source_breakdown', '유입 경로별 표'],
] as const;

/**
 * 이 상품의 비즈니스 리포트, CSV, PDF 버튼 노출과 리포트 집계 기간을 정한다. 어드민의 리포트와 CSV, PDF 는 노출 설정과
 * 무관하게 열린다. 비즈니스 리포트를 끄면 CSV, PDF 스위치가 꺼진 모양이 되고 눌리지 않는다. 다시 켜면 켜짐으로 돌아오고
 * 눌린다(끄기 전의 값은 기억하지 않는다). 서버도 같은 규칙으로 저장한다.
 *
 * 집계 기간(LC-3711)은 어드민과 기업 회원의 리포트, 진행 중 광고, 계약 합계가 세는 기간이다. 둘 다 비우면 상품 기간이고,
 * 상품 기간 밖도 된다. 광고 구좌 숫자는 광고 카드로 들어온 것만 세서 기간을 넓혀도 거의 그대로이고 공고 전체 숫자가 는다.
 */
export function ReportSettingsCard({
  contractId,
  report,
}: {
  contractId: number;
  report: ContractProductReport;
}) {
  const save = useSaveReportSettings(contractId, report.product.contractProductId);
  const saved = report.settings;
  const [draft, setDraft] = useState<AdminAdvertisementReportSettingsResponse>(saved);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const { data: featureFlags } = useFeatureFlags();
  const flagStates = FLAG_LABELS.flatMap(([key, label]) => {
    const flag = featureFlags?.find((item) => item.key === key);
    return flag ? [{ key, label, enabled: flag.enabled }] : [];
  });

  const reportOff = !draft.businessReportVisible;
  const draftStart = draft.reportStartDate ?? '';
  const draftEnd = draft.reportEndDate ?? '';
  const changed =
    draft.businessReportVisible !== saved.businessReportVisible ||
    draft.csvDownloadVisible !== saved.csvDownloadVisible ||
    draft.pdfDownloadVisible !== saved.pdfDownloadVisible ||
    draftStart !== (saved.reportStartDate ?? '') ||
    draftEnd !== (saved.reportEndDate ?? '');
  const periodError =
    Boolean(draftStart) !== Boolean(draftEnd)
      ? '집계 시작일과 종료일을 함께 넣어 주세요.'
      : draftStart && draftEnd && draftStart > draftEnd
        ? '집계 시작일은 종료일과 같거나 앞서야 해요.'
        : null;
  const productPeriod = `${report.product.startDate} ~ ${report.product.endDate}`;

  const setBusinessReport = (visible: boolean) =>
    setDraft((current) => ({
      ...current,
      businessReportVisible: visible,
      csvDownloadVisible: visible,
      pdfDownloadVisible: visible,
    }));

  const run = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const result = await save({
        ...draft,
        reportStartDate: draftStart || undefined,
        reportEndDate: draftEnd || undefined,
      });
      if (result) setDraft(result);
      setMessage({ tone: 'success', text: '리포트 설정을 저장했어요.' });
    } catch (failure) {
      setMessage({
        tone: 'error',
        text: advertisementErrorMessage(failure, '리포트 설정을 저장하지 못했어요.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4"
      data-pdf-hide
      aria-label="비즈니스 리포트 설정"
    >
      <h3 className="text-sm font-semibold text-gray-900">비즈니스 리포트 설정</h3>
      <p className="text-xs text-gray-500">
        이 상품을 기업 회원에게 어떻게 보일지 정해요. 어드민의 리포트, CSV, PDF는 이 설정과 상관없이
        열려요.
      </p>
      <div className="flex flex-col gap-2">
        <Toggle
          label="비즈니스 리포트"
          checked={draft.businessReportVisible}
          disabled={saving}
          onChange={setBusinessReport}
        />
        <Toggle
          label="CSV로 내려받기"
          checked={draft.csvDownloadVisible}
          disabled={saving || reportOff}
          onChange={(checked) =>
            setDraft((current) => ({ ...current, csvDownloadVisible: checked }))
          }
        />
        <Toggle
          label="PDF로 저장하기"
          checked={draft.pdfDownloadVisible}
          disabled={saving || reportOff}
          onChange={(checked) =>
            setDraft((current) => ({ ...current, pdfDownloadVisible: checked }))
          }
        />
      </div>
      <p className="text-xs text-gray-500">비즈니스 리포트를 끄면 CSV, PDF도 함께 꺼져요</p>
      <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
        <h4 className="text-[13px] font-semibold text-gray-900">리포트 집계 기간</h4>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">
            집계 시작일
            <Input
              type="date"
              value={draftStart}
              disabled={saving}
              onChange={(event) =>
                setDraft((current) => ({ ...current, reportStartDate: event.target.value }))
              }
              className="h-9 w-40 px-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">
            집계 종료일
            <Input
              type="date"
              value={draftEnd}
              disabled={saving}
              onChange={(event) =>
                setDraft((current) => ({ ...current, reportEndDate: event.target.value }))
              }
              className="h-9 w-40 px-2 text-sm"
            />
          </label>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving || (!draftStart && !draftEnd)}
            onClick={() =>
              setDraft((current) => ({
                ...current,
                reportStartDate: undefined,
                reportEndDate: undefined,
              }))
            }
          >
            상품 기간으로 되돌리기
          </Button>
        </div>
        <p className="text-xs text-gray-500">
          비우면 상품 기간({productPeriod})으로 세요. 상품 기간 밖도 고를 수 있고, 오늘 이후는
          오늘까지만 세요. 광고 구좌 숫자는 광고 카드로 들어온 것만 세서 거의 그대로이고, 공고 전체
          숫자가 늘어나요.
        </p>
        {periodError ? <Callout tone="error">{periodError}</Callout> : null}
      </div>
      {flagStates.map((flag) => (
        <p key={flag.key} className="text-xs text-gray-500">
          {flag.label}: 전체 설정에서 {flag.enabled ? '켜져' : '꺼져'} 있어요. 이 화면에서는 바꿀 수
          없어요.
        </p>
      ))}
      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={saving || !changed || Boolean(periodError)}
          onClick={() => void run()}
        >
          {saving ? '저장 중' : '설정 저장'}
        </Button>
      </div>
    </section>
  );
}
