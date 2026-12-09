import { useSearchParams } from 'react-router';
import { Callout } from '@ogonggo/ui';
import { useSalesDealTable, useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { RevenueDashboard } from './RevenueDashboard';

/**
 * 세일즈 보드의 `매출` 탭(`/sales/board?view=revenue`). 실제 결제된 매출(결제 완료 딜)만 본다(2026-12-09 사용자, PRD
 * `prd-sales-deal-board.md` 10). 딜을 고치는 노션식 표와 딜 CSV 가져오기는 `목록` 탭에 있다. 미결제·진행 중 숫자도 목록 탭의
 * 한 줄 요약이 맡는다.
 *
 * 페이지가 페이지를 가져오지 않도록 앱 라우트가 이 패널을 보드에 넣는다(`app/routes.tsx`). 옛 주소 `/sales/revenue` 는 이
 * 탭으로 넘어간다. 결제 완료 목록의 줄을 누르면 그 딜을 펼친 리드 상세가 뜨고 주소(`?lead=`·`?deal=`)에 남는다. 상세 모달은
 * 보드가 그린다.
 *
 * 딜 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-deal`).
 */
export function SalesRevenuePanel() {
  const [, setSearchParams] = useSearchParams();
  const { data: deals = [], isPending, isError } = useSalesDeals();
  // 상품별 매출은 딜 표의 선택 속성(`유형`·`상품`)으로 나눈다.
  const properties = useSalesDealTable().data?.properties ?? [];

  if (isError) return <Callout tone="error">딜을 불러오지 못했습니다.</Callout>;
  if (isPending) return <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>;
  return (
    <RevenueDashboard
      deals={deals}
      properties={properties}
      today={todayInSeoul()}
      onOpenDeal={(deal) => {
        const next = new URLSearchParams(window.location.search);
        next.set('lead', String(deal.salesLeadId));
        next.set('deal', String(deal.id));
        setSearchParams(next);
      }}
    />
  );
}
