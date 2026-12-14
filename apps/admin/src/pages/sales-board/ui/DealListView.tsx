import { useState } from 'react';
import { Button } from '@ogonggo/ui';
import { useSalesDealTable } from '@/entities/sales-deal/api/useSalesDeals';
import { summarizeMonth } from '@/entities/sales-deal/model/aggregate';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { DealCsvImportModal } from '@/features/sales-deal-import';
import { formatCount } from '@/shared/lib/format';
import { DealTable, useDealTableView } from '@/widgets/sales-deal-table';

/**
 * 세일즈 보드의 `목록` 보기(`?view=list`, PRD `prd-sales-deal-board.md` 4·10장). 딜 관리 화면이다. 노션식 딜 표이고, 보드
 * 필터(검색·구분·카테고리·담당자·분기·오늘 팔로업)를 먼저 건 딜을 받아 표의 필터·정렬을 그 위에 건다.
 *
 * - 표 위 한 줄 요약: 지금 보이는 딜(표 필터까지 건 행) 중 이번 달(KST) 딜의 결제 완료 금액, 미결제 금액, 딜 수(2026-12-09
 *   사용자). 금액은 연결한 계약 기준이다(LC-3740). 딜의 달은 계약 결제일, 없으면 만든 날이고, 결제 완료 금액은 결제일이 이번
 *   달인 것만 센다. 그래프는 두지 않는다. 그래프와 실제 매출은 `매출` 탭이 맡는다.
 * - `CSV 가져오기`: 옛 대시보드 딜 파일이나 다른 CSV 를 딜로 옮겨 온다. 딜 표 문서를 받은 뒤에만 열린다 — 프리셋이 기존 속성을
 *   이름으로 찾기 때문이다.
 * - 딜 이름 칸의 `열기` 는 그 딜의 딜 보기(`?deal=`)를, 리드 칸은 리드 상세를 띄운다. 칸은 그 자리에서 고친다.
 */
export function DealListView({
  deals,
  onOpenLead,
  onOpenDeal,
}: {
  deals: SalesDeal[];
  onOpenLead: (salesLeadId: number) => void;
  onOpenDeal: (deal: SalesDeal) => void;
}) {
  const { editor, error, setError, options, columns, rows } = useDealTableView(deals);
  const tableReady = useSalesDealTable().isSuccess;
  const [isImporting, setIsImporting] = useState(false);
  const month = todayInSeoul().slice(0, 7);
  const summary = summarizeMonth(rows, month);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p
          aria-label="이번 달 딜 매출 요약"
          title="이번 달 딜만 셉니다. 딜의 달은 결제일, 없으면 기간 시작일, 없으면 만든 날입니다."
          className="text-sm text-gray-600 [font-variant-numeric:tabular-nums]"
        >
          {Number(month.slice(5, 7))}월 결제 완료{' '}
          <strong className="text-gray-900">{formatCount(summary.revenue)}원</strong>
          {' · '}미결제 <strong className="text-gray-900">{formatCount(summary.unpaid)}원</strong>
          {' · '}딜 {formatCount(summary.count)}건
        </p>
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
      <DealTable
        rows={rows}
        totalCount={deals.length}
        columns={columns}
        options={options}
        editor={editor}
        error={error}
        onError={setError}
        onOpenLead={onOpenLead}
        onOpenDeal={onOpenDeal}
      />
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
