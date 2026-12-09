import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout } from '@ogonggo/ui';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import {
  useSalesRevenueOptions,
  useSalesRevenueTable,
  useSalesRevenueTableEditor,
  useSalesRevenues,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import { useSalesTable } from '@/entities/sales-table/api/useSalesTable';
import { applyView, orderColumns } from '@/entities/sales-table/model/table';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import {
  TITLE_KEY,
  byPeriodDesc,
  leadColumns,
  revenueColumns,
  type RevenueColumn,
} from '../model/columns';
import { RevenueCsvImportModal } from './RevenueCsvImportModal';
import { RevenueDashboard } from './RevenueDashboard';
import { RevenueTable } from './RevenueTable';

/**
 * 비즈니스 > 세일즈 > 매출. 리드·고객사에 붙은 결제(매출 기록)를 노션식 표로 적고, 위 대시보드로 합계를 본다. 옛 세일즈
 * 대시보드의 딜을 옮겨 올 자리다.
 *
 * 표의 필터·정렬·숨기기·폭과 사용자 속성은 매출 표 문서 하나로 저장되어 팀 모두에게 같게 보인다(리드 표와 따로다). 대시보드는
 * 표의 필터 결과를 그대로 받는다. 리드 칸(단계·담당자 등)은 세일즈 보드에서 온 읽기 전용 칸이라 기본으로 숨긴다. 회사 칸을 누르면 그 리드·고객사 상세가 뜨고, 열린 상세는 주소(`?lead=`)에 남는다.
 *
 * 표 위 `CSV 가져오기` 로 옛 대시보드 딜 파일이나 다른 CSV 를 한 번에 옮겨 온다(`RevenueCsvImportModal`). 매출 표 문서를 받은
 * 뒤에만 열린다 — 프리셋이 기존 속성을 이름으로 찾기 때문이다.
 *
 * 매출 기록 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-revenue`).
 */
export function SalesRevenuePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [error, setError] = useState<unknown>(null);
  const editor = useSalesRevenueTableEditor(setError);
  const { data: revenues = [], isPending, isError } = useSalesRevenues();
  const { options, isPending: optionsPending } = useSalesRevenueOptions();
  const tableReady = useSalesRevenueTable().isSuccess;
  const [isImporting, setIsImporting] = useState(false);
  // 세일즈 보드 목록 표의 사용자 속성. 매출 표의 리드 칸이 그 값을 읽는다.
  const leadProperties = useSalesTable().data?.properties ?? [];
  const { properties, view } = editor.table;
  const columns = orderColumns<RevenueColumn>(
    [...revenueColumns(properties, options), ...leadColumns(leadProperties)],
    view,
    TITLE_KEY,
  );
  const rows = applyView(revenues, columns, view, byPeriodDesc);
  const openLeadId = Number(searchParams.get('lead'));

  const setLead = (salesLeadId: number | null) => {
    const next = new URLSearchParams(window.location.search);
    if (salesLeadId) next.set('lead', String(salesLeadId));
    else next.delete('lead');
    setSearchParams(next);
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900">매출</h1>
        <span className="text-sm text-gray-500">{isPending ? '' : `${revenues.length}건`}</span>
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          disabled={!tableReady || optionsPending}
          onClick={() => setIsImporting(true)}
        >
          CSV 가져오기
        </Button>
      </div>

      {isError ? (
        <Callout tone="error">매출 기록을 불러오지 못했습니다.</Callout>
      ) : isPending || optionsPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : (
        <>
          <RevenueDashboard
            rows={rows}
            filtered={rows.length !== revenues.length}
            properties={properties}
            options={options}
            today={todayInSeoul()}
          />
          <RevenueTable
            rows={rows}
            totalCount={revenues.length}
            columns={columns}
            options={options}
            editor={editor}
            error={error}
            onError={setError}
            onOpenLead={setLead}
          />
        </>
      )}

      {isImporting ? (
        <RevenueCsvImportModal
          editor={editor}
          statuses={options.statuses}
          onClose={() => setIsImporting(false)}
        />
      ) : null}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog
          salesLeadId={openLeadId}
          onClose={() => setLead(null)}
          onOpenLead={setLead}
        />
      ) : null}
    </>
  );
}
