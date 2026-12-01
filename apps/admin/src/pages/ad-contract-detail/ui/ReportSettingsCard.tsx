import { useState } from 'react';
import { Button, Callout, Toggle } from '@ogonggo/ui';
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
 * 이 상품의 비즈니스 리포트, CSV, PDF 버튼 노출을 정한다. 어드민의 리포트와 CSV, PDF 는 이 설정과 무관하게 열린다.
 * 비즈니스 리포트를 끄면 CSV, PDF 스위치가 꺼진 모양이 되고 눌리지 않는다. 다시 켜면 켜짐으로 돌아오고 눌린다(끄기 전의
 * 값은 기억하지 않는다). 서버도 같은 규칙으로 저장한다.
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
  const changed =
    draft.businessReportVisible !== saved.businessReportVisible ||
    draft.csvDownloadVisible !== saved.csvDownloadVisible ||
    draft.pdfDownloadVisible !== saved.pdfDownloadVisible;

  const setBusinessReport = (visible: boolean) =>
    setDraft(
      visible
        ? { businessReportVisible: true, csvDownloadVisible: true, pdfDownloadVisible: true }
        : { businessReportVisible: false, csvDownloadVisible: false, pdfDownloadVisible: false },
    );

  const run = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const result = await save(draft);
      if (result) setDraft(result);
      setMessage({ tone: 'success', text: '노출 설정을 저장했어요.' });
    } catch (failure) {
      setMessage({
        tone: 'error',
        text: advertisementErrorMessage(failure, '노출 설정을 저장하지 못했어요.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4"
      data-pdf-hide
      aria-label="비즈니스 리포트 노출 설정"
    >
      <h3 className="text-sm font-semibold text-gray-900">비즈니스 리포트 노출 설정</h3>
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
      {flagStates.map((flag) => (
        <p key={flag.key} className="text-xs text-gray-500">
          {flag.label}: 전체 설정에서 {flag.enabled ? '켜져' : '꺼져'} 있어요. 이 화면에서는 바꿀 수
          없어요.
        </p>
      ))}
      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <div className="flex justify-end">
        <Button size="sm" disabled={saving || !changed} onClick={() => void run()}>
          {saving ? '저장 중' : '설정 저장'}
        </Button>
      </div>
    </section>
  );
}
