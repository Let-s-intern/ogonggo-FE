import { useState } from 'react';
import {
  useSalesDealOptions,
  useSalesDealTableEditor,
} from '@/entities/sales-deal/api/useSalesDeals';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { useSalesManagerOptions } from '@/entities/sales-lead/api/useSalesLeads';
import { useSalesTable } from '@/entities/sales-table/api/useSalesTable';
import { applyView, orderColumns } from '@/entities/sales-table/model/table';
import { TITLE_KEY, byRevenueDateDesc, dealColumns, leadColumns, type DealColumn } from './columns';

/**
 * 딜 표 하나를 그리는 데 드는 것(표 문서 편집, 단계 선택지, 컬럼, 뷰를 건 행, 표 위 오류). 세일즈 보드의 `목록` 탭과 `매출`
 * 탭이 같이 쓴다. 두 탭은 딜 표 문서 하나를 함께 써 필터·정렬·숨기기·폭이 같다.
 *
 * `deals` 는 뷰를 걸기 전 행이다. 목록 탭은 보드 필터를 먼저 건 딜을, 매출 탭은 모든 딜을 넘긴다.
 */
export function useDealTableView(deals: SalesDeal[]) {
  const [error, setError] = useState<unknown>(null);
  const editor = useSalesDealTableEditor(setError);
  const { options } = useSalesDealOptions();
  const { data: managers } = useSalesManagerOptions();
  // 세일즈 보드 목록 표의 사용자 속성. 딜 표의 리드 칸이 그 값을 읽는다.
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
  return { editor, error, setError, options, properties, columns, rows };
}
