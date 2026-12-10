import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  getSalesBoard,
  getSalesBoardCalendar,
  type GetSalesBoardCalendarParams,
  type GetSalesBoardParams,
} from '@ogonggo/api/src/admin';
import { omitEmpty } from '@/shared/api/omitEmpty';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 세일즈 보드(`/api/v1/admin/sales-board`). 카드 하나가 리드·고객사 행 하나다. 화면의 칸반은 딜 중심이라(PRD
 * `prd-sales-deal-board.md`) 이 카드로 칸을 그리지 않는다. 입력줄의 대상 고르기와 팔로업(리드의 예정 메모), 리드 표가 읽는다.
 *
 * 보드 쿼리는 리드·고객사 키(`['admin', 'sales-leads']`) 아래에 둔다. 카드는 행·타임라인 메모·계약을 읽어 서버가 그때 묶는
 * 값이라, 리드 상세·메모·옵션을 바꾸는 변경이 이미 무효화하는 그 키 아래에 있어야 보드도 함께 다시 읽힌다.
 */
const SALES_LEADS_KEY = ['admin', 'sales-leads'] as const;
const BOARD_CARDS_KEY = [...SALES_LEADS_KEY, 'board-cards'] as const;
const BOARD_CALENDAR_KEY = [...SALES_LEADS_KEY, 'board-calendar'] as const;

/**
 * 보드 필터. URL 쿼리 그대로라 모두 문자열이고 빈 문자열은 조건 없음이다. `kind` 는 `LEAD`·`CUSTOMER`,
 * `stageOptionId`·`sourceOptionId`·`categoryOptionId`·`managerUserId` 는 id 글자, `quarter` 는 `2026-Q4` 모양이다.
 */
export type SalesBoardFilters = {
  kind: string;
  stageOptionId: string;
  sourceOptionId: string;
  categoryOptionId: string;
  managerUserId: string;
  quarter: string;
  keyword: string;
};

/**
 * 값은 화면 선택지에서 오므로 스펙과 같다. 숫자도 URL 에는 글자로 실리므로 글자 그대로 넘긴다. 생성 함수의 URL 빌더는
 * 값을 `String()` 으로 싣는다.
 */
const toParams = <P>(filters: Record<string, string>) => omitEmpty(filters) as unknown as P;

/** 리드 카드와 리드 단계 칸. 쪽을 나누지 않고 한 번에 받는다. */
export function useSalesBoard(filters: SalesBoardFilters) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...BOARD_CARDS_KEY, filters],
    queryFn: () => unwrapData(getSalesBoard(toParams<GetSalesBoardParams>(filters))),
  });
}

/** 캘린더 보기. `from`·`to` 는 `YYYY-MM-DD`(당일 포함)이고 서버가 62일까지만 받는다. 필터는 칸반과 같다. */
export function useSalesBoardCalendar(params: SalesBoardFilters & { from: string; to: string }) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...BOARD_CALENDAR_KEY, params],
    queryFn: () => unwrapData(getSalesBoardCalendar(toParams<GetSalesBoardCalendarParams>(params))),
  });
}
