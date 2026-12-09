import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout } from '@ogonggo/ui';
import {
  useSalesDealOptions,
  useSalesDealTable,
  useSalesDealTableEditor,
  useSalesDeals,
} from '@/entities/sales-deal/api/useSalesDeals';
import { useSalesManagerOptions } from '@/entities/sales-lead/api/useSalesLeads';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { CONTRACT_STATUS_OPTIONS } from '@/entities/sales-revenue/model/revenueContract';
import { useSalesTable } from '@/entities/sales-table/api/useSalesTable';
import { applyView, orderColumns } from '@/entities/sales-table/model/table';
import {
  TITLE_KEY,
  byRevenueDateDesc,
  dealColumns,
  leadColumns,
  type DealColumn,
} from '../model/columns';
import { DealTable } from './DealTable';
import { RevenueCsvImportModal } from './RevenueCsvImportModal';
import { RevenueDashboard } from './RevenueDashboard';

/**
 * 세일즈 보드의 `매출` 탭(`/sales/board?view=revenue`, 2026-12-09 사용자). 매출의 기준은 딜이다(PRD `prd-sales-deal.md`). 리드·
 * 고객사 행에 붙은 딜을 노션식 표로 보고, 위 대시보드로 합계를 본다. 새 행은 리드를 먼저 고르는 딜이다.
 *
 * 페이지가 페이지를 가져오지 않도록 앱 라우트가 이 패널을 보드에 넣는다(`app/routes.tsx`). 옛 주소 `/sales/revenue` 는 이
 * 탭으로 넘어간다.
 *
 * 표의 필터·정렬·숨기기·폭과 사용자 속성은 딜 표 문서 하나로 저장되어 팀 모두에게 같게 보인다(리드 표와 따로다). 대시보드는
 * 표의 필터 결과를 그대로 받는다. 리드 롤업 칸(단계·담당자 등)은 세일즈 보드에서 온 읽기 전용 칸이라 기본으로 숨긴다. 리드 칸을
 * 누르면 그 리드·고객사 상세가 뜨고, 열린 상세는 주소(`?lead=`)에 남는다. 상세 모달은 보드가 그린다.
 *
 * 표 위 `CSV 가져오기` 로 옛 대시보드 딜 파일이나 다른 CSV 를 딜로 옮겨 온다(`RevenueCsvImportModal`). 딜 표 문서를 받은 뒤에만
 * 열린다 — 프리셋이 기존 속성을 이름으로 찾기 때문이다.
 *
 * 딜 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-deal`).
 */
export function SalesRevenuePanel() {
  const [, setSearchParams] = useSearchParams();
  const [error, setError] = useState<unknown>(null);
  const editor = useSalesDealTableEditor(setError);
  const { data: deals = [], isPending, isError } = useSalesDeals();
  const { options } = useSalesDealOptions();
  const { data: managers } = useSalesManagerOptions();
  const tableReady = useSalesDealTable().isSuccess;
  const [isImporting, setIsImporting] = useState(false);
  // 세일즈 보드 목록 표의 사용자 속성. 매출 표의 리드 칸이 그 값을 읽는다.
  const leadProperties = useSalesTable().data?.properties ?? [];
  const { properties, view } = editor.table;
  const columns = orderColumns<DealColumn>(
    [
      ...dealColumns(
        properties,
        options,
        (managers ?? []).map((option) => ({ id: option.value, name: option.label })),
      ),
      ...leadColumns(leadProperties),
    ],
    view,
    TITLE_KEY,
  );
  const rows = applyView(deals, columns, view, byRevenueDateDesc);

  const setLead = (salesLeadId: number | null) => {
    const next = new URLSearchParams(window.location.search);
    if (salesLeadId) next.set('lead', String(salesLeadId));
    else next.delete('lead');
    setSearchParams(next);
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="text-sm text-gray-500">{isPending ? '' : `딜 ${deals.length}건`}</span>
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          disabled={!tableReady}
          onClick={() => setIsImporting(true)}
        >
          CSV 가져오기
        </Button>
      </div>

      {isError ? (
        <Callout tone="error">딜을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : (
        <>
          <RevenueDashboard
            rows={rows}
            filtered={rows.length !== deals.length}
            options={options}
            properties={properties}
            today={todayInSeoul()}
          />
          <DealTable
            rows={rows}
            totalCount={deals.length}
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
          statuses={CONTRACT_STATUS_OPTIONS}
          onClose={() => setIsImporting(false)}
        />
      ) : null}
    </>
  );
}
