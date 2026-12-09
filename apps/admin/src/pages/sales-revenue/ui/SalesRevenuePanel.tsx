import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout } from '@ogonggo/ui';
import { useSalesDealTable, useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { DealTable, useDealTableView } from '@/widgets/sales-deal-table';
import { DealCsvImportModal } from './DealCsvImportModal';
import { RevenueDashboard } from './RevenueDashboard';

/**
 * 세일즈 보드의 `매출` 탭(`/sales/board?view=revenue`, 2026-12-09 사용자). 매출의 기준은 딜이다(PRD `prd-sales-deal.md`). 리드·
 * 고객사 행에 붙은 딜을 노션식 표로 보고, 위 대시보드로 합계를 본다. 새 행은 리드를 먼저 고르는 딜이다.
 *
 * 페이지가 페이지를 가져오지 않도록 앱 라우트가 이 패널을 보드에 넣는다(`app/routes.tsx`). 옛 주소 `/sales/revenue` 는 이
 * 탭으로 넘어간다.
 *
 * 표의 필터·정렬·숨기기·폭과 사용자 속성은 딜 표 문서 하나로 저장되어 팀 모두에게 같게 보인다(리드 표와 따로다). 대시보드는
 * 표의 필터 결과를 그대로 받는다. 리드 롤업 칸(카테고리·담당자 등)은 세일즈 보드에서 온 읽기 전용 칸이라 기본으로 숨긴다. 리드 칸을
 * 누르면 그 리드·고객사 상세가, 딜 이름 칸의 `열기` 는 그 딜을 펼친 리드 상세가 뜬다. 열린 상세는 주소(`?lead=`·`?deal=`)에
 * 남는다. 상세 모달은 보드가 그린다. 표는 세일즈 보드의 `목록` 탭과 같은 딜 표(`widgets/sales-deal-table`)다.
 *
 * 표 위 `CSV 가져오기` 로 옛 대시보드 딜 파일이나 다른 CSV 를 딜로 옮겨 온다(`DealCsvImportModal`). 딜 표 문서를 받은 뒤에만
 * 열린다 — 프리셋이 기존 속성을 이름으로 찾기 때문이다.
 *
 * 딜 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-deal`).
 */
export function SalesRevenuePanel() {
  const [, setSearchParams] = useSearchParams();
  const { data: deals = [], isPending, isError } = useSalesDeals();
  const tableReady = useSalesDealTable().isSuccess;
  const [isImporting, setIsImporting] = useState(false);
  const { editor, error, setError, options, properties, columns, rows } = useDealTableView(deals);

  /** 리드 상세를 연다. 딜을 주면 그 딜을 펼친다. */
  const open = (salesLeadId: number, salesDealId?: number) => {
    const next = new URLSearchParams(window.location.search);
    next.set('lead', String(salesLeadId));
    if (salesDealId) next.set('deal', String(salesDealId));
    else next.delete('deal');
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
            onOpenLead={open}
            onOpenDeal={(deal) => open(deal.salesLeadId, deal.id)}
          />
        </>
      )}

      {isImporting ? (
        <DealCsvImportModal
          editor={editor}
          stages={options.stages}
          onClose={() => setIsImporting(false)}
        />
      ) : null}
    </>
  );
}
