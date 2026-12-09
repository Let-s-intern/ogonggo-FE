import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { DealTable, useDealTableView } from '@/widgets/sales-deal-table';

/**
 * 세일즈 보드의 `목록` 보기(`?view=list`, PRD `prd-sales-deal-board.md` 4장). 노션식 딜 표이고 `매출` 탭과 같은 표다(표 문서도
 * 같다). 보드 필터(검색·구분·카테고리·담당자·분기·오늘 팔로업)를 먼저 건 딜을 받고, 표의 필터·정렬은 그 위에 건다.
 *
 * 딜 이름 칸의 `열기` 는 그 딜을 펼친 리드 상세를, 리드 칸은 리드 상세를 띄운다. 칸은 그 자리에서 고친다.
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
  return (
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
  );
}
