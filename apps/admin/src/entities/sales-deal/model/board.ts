import type { SalesTableProperty } from '@/entities/sales-table/model/types';
import type { SalesDeal } from './types';

/**
 * 세일즈 보드의 딜 기준 필터와 카드 계산(PRD `prd-sales-deal-board.md` 3·8장). 칸반·목록·캘린더가 같은 필터를 쓴다. 딜 API 는
 * 한 번에 전부 주고 거르기는 화면이 한다. React 를 쓰지 않는 순수 함수만 두어 노드에서 바로 돌려 볼 수 있다.
 *
 * `오늘 팔로업` 은 리드의 예정 메모로 정해져 여기 없다. 딜이 붙은 예정도 그 리드의 메모라, 보드 카드의 예정(리드마다 하나)이
 * 오늘까지인 리드의 딜이 팔로업이다. 부르는 쪽이 그 리드 id 를 넘겨 거른다.
 */

/** URL 쿼리 그대로라 모두 글자이고 빈 글자는 조건 없음이다. `kind` 는 `LEAD`·`CUSTOMER`, `quarter` 는 `2026-Q4` 모양이다. */
export interface DealBoardFilters {
  keyword: string;
  kind: string;
  categoryOptionId: string;
  managerUserId: string;
  quarter: string;
}

/** `2026-Q4` → 그 분기의 첫날과 다음 분기 첫날(`YYYY-MM-DD`). 모양이 틀리면 `undefined`. */
export function quarterRange(text: string): [start: string, end: string] | undefined {
  const match = /^(\d{4})-Q([1-4])$/.exec(text);
  if (!match) return undefined;
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  const day = (y: number, month: number) => `${y}-${String(month).padStart(2, '0')}-01`;
  return [
    day(year, (quarter - 1) * 3 + 1),
    quarter === 4 ? day(year + 1, 1) : day(year, quarter * 3 + 1),
  ];
}

/** 날짜가 분기 안인지. 분기가 비었으면 늘 참, 틀린 분기는 조건 없음으로 본다. 날짜가 없으면 분기를 골랐을 때 거짓이다. */
export function inQuarter(date: string | null | undefined, quarter: string): boolean {
  const range = quarter ? quarterRange(quarter) : undefined;
  if (!range) return true;
  return date != null && date >= range[0] && date < range[1];
}

const includes = (texts: (string | null | undefined)[], keyword: string) => {
  const key = keyword.trim().toLowerCase();
  return !key || texts.some((text) => text?.toLowerCase().includes(key));
};

/** 연결한 계약의 광고 상품 중 가장 이른 노출 시작일. 계약이 없거나 기간을 정한 상품이 없으면 `null` 이다. */
export function earliestExposureStart(
  deal: Pick<SalesDeal, 'advertisementContract'>,
): string | null {
  const starts = (deal.advertisementContract?.products ?? []).flatMap((product) =>
    product.startDate ? [product.startDate] : [],
  );
  return starts.length === 0 ? null : starts.reduce((a, b) => (a < b ? a : b));
}

/**
 * 딜 하나가 보드 필터에 맞는지. 검색은 딜 이름·회사·담당자(리드의 사람) 이름 부분 일치(대소문자 무시), 구분·카테고리는 딜이 붙은
 * 리드의 값, 담당자는 딜 담당자, 분기는 연결한 계약의 가장 이른 노출 시작일이다(`earliestExposureStart`). 계약이 없거나 노출
 * 기간이 없는 딜은 분기를 고르면 빠진다.
 */
export function matchesDeal(deal: SalesDeal, filters: DealBoardFilters): boolean {
  const lead = deal.salesLead;
  return (
    includes([deal.name, lead.companyName, lead.name], filters.keyword) &&
    (!filters.kind || lead.kind === filters.kind) &&
    (!filters.categoryOptionId || String(lead.category?.id ?? '') === filters.categoryOptionId) &&
    (!filters.managerUserId || String(deal.manager?.userId ?? '') === filters.managerUserId) &&
    inQuarter(earliestExposureStart(deal), filters.quarter)
  );
}

/** 카드에 적는 상품 속성 이름. 딜 표의 사용자 선택 속성 중 이름이 이것인 첫 속성을 쓴다. */
const PRODUCT_PROPERTY_NAMES = ['유형', '상품'];

/** 딜의 상품(선택지 이름). 이름이 `유형`·`상품` 인 선택 속성이 없거나 값이 없으면 `null` 이다. */
export function dealProductName(deal: SalesDeal, properties: SalesTableProperty[]): string | null {
  const property = properties.find(
    (item) => item.type === 'SELECT' && PRODUCT_PROPERTY_NAMES.includes(item.name.trim()),
  );
  if (!property) return null;
  const value = deal.customFields[property.id];
  return property.options.find((option) => option.id === value)?.name ?? null;
}

/** 칸 안의 순서. 만든 순(최근 먼저)이고, 같으면 id 큰 순이다. */
export function sortBoardDeals(deals: SalesDeal[]): SalesDeal[] {
  return [...deals].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** `시작 전` 칸의 리드 카드에 쓰는 리드·고객사 값. 보드 카드(`/sales-board/cards`)의 일부다. */
export interface BoardLeadCard {
  id: number;
  kind: string;
  companyName: string;
  name?: string | null;
  category?: { id: number } | null;
  lastContactedDate?: string | null;
  registeredAt: string;
}

/**
 * 리드 카드에 거는 보드 필터. 검색(회사·담당자 이름), 구분, 카테고리만 건다(2026-12-09 사용자). 담당자·분기는 딜의 담당자와
 * 기간이라 리드 카드에는 걸지 않는다.
 */
export function matchesLeadCard(card: BoardLeadCard, filters: DealBoardFilters): boolean {
  const keyword = filters.keyword.trim().toLowerCase();
  if (
    keyword &&
    ![card.companyName, card.name].some((text) => text?.toLowerCase().includes(keyword))
  ) {
    return false;
  }
  if (filters.kind && card.kind !== filters.kind) return false;
  if (filters.categoryOptionId && String(card.category?.id ?? '') !== filters.categoryOptionId) {
    return false;
  }
  return true;
}

/** 리드 카드 순서. 마지막 컨택이 늦은 순(없으면 뒤), 같으면 최근 등록 순, 그다음 id 큰 순이다. */
export function sortLeadCards<Card extends BoardLeadCard>(cards: Card[]): Card[] {
  return [...cards].sort(
    (a, b) =>
      (b.lastContactedDate ?? '').localeCompare(a.lastContactedDate ?? '') ||
      b.registeredAt.localeCompare(a.registeredAt) ||
      b.id - a.id,
  );
}

/** 리드 카드를 단계 칸에 놓을 때 딜 이름 기본값. `<회사명> 2026년 4분기` 처럼 오늘(`YYYY-MM-DD`)의 분기를 붙인다. */
export function defaultDealName(companyName: string, today: string): string {
  const year = today.slice(0, 4);
  const quarter = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1;
  return `${companyName.trim()} ${year}년 ${quarter}분기`;
}
