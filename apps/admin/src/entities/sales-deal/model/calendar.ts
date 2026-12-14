import type { SalesDeal } from './types';

/**
 * 세일즈 보드 캘린더의 딜 계산(PRD `prd-sales-deal-board.md` 5장). React 를 쓰지 않는 순수 함수라 노드에서 바로 돌려 본다.
 *
 * - 광고 노출 기간: 딜에 연결한 계약의 광고 상품마다 노출 시작일~종료일을 막대로 그린다. 한쪽만 있으면 그날 하루 막대다. 둘 다
 *   없으면 그리지 않는다. 종료일이 시작일보다 앞이면 둘을 바꿔 그린다.
 * - 예정 메모: 붙은 딜이 있으면 딜 이름으로, 없으면 리드 이름으로 보인다. 붙은 딜이 지워졌거나 다른 리드로 옮겨졌으면 딜이
 *   없는 메모로 본다.
 */

/** 캘린더 API 의 예정 메모에서 이 계산이 읽는 값. 서버는 없는 값을 `null` 로 준다. */
export interface CalendarNoteInput {
  id: number;
  type: string;
  date: string;
  content?: string;
  overdue: boolean;
  card: { id: number; companyName: string; name?: string | null };
  salesDealId?: number | null;
}

export interface DealPeriod {
  deal: SalesDeal;
  /** 계약 상품 순서(0부터). 같은 딜의 막대를 가른다. */
  index: number;
  productName: string;
  startDate: string;
  endDate: string;
}

export interface CalendarNote {
  id: number;
  date: string;
  content: string;
  overdue: boolean;
  salesLeadId: number;
  /** 메모의 리드. 딜이 없을 때 이름을 보인다. */
  card: CalendarNoteInput['card'];
  /** 붙은 딜. 없으면 리드 이름으로 보인다. */
  deal: SalesDeal | null;
}

/** `from`~`to`(당일 포함)와 겹치는 광고 노출 기간. 이른 시작부터, 같으면 딜 id·상품 순이다. */
export function dealPeriods(deals: SalesDeal[], from: string, to: string): DealPeriod[] {
  return deals
    .flatMap((deal) =>
      (deal.advertisementContract?.products ?? []).flatMap((product, index) => {
        const first = product.startDate ?? product.endDate;
        const last = product.endDate ?? product.startDate;
        if (!first || !last) return [];
        const [startDate, endDate] = first <= last ? [first, last] : [last, first];
        return startDate <= to && endDate >= from
          ? [{ deal, index, productName: product.productName, startDate, endDate }]
          : [];
      }),
    )
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) || a.deal.id - b.deal.id || a.index - b.index,
    );
}

/**
 * 캘린더에 그릴 예정 메모. 예정(`SCHEDULED`)만 남긴다.
 *
 * - 딜이 붙은 메모는 그 딜이 `shownDeals`(보드 필터를 건 딜)에 있을 때만 남긴다.
 * - 딜이 없는 메모는 `showLead(리드 id)` 가 참일 때만 남긴다.
 * - `allDeals` 는 붙은 딜을 찾는 데 쓴다(필터와 무관하게 모든 딜).
 */
export function calendarNotes(
  notes: CalendarNoteInput[],
  allDeals: SalesDeal[],
  shownDeals: SalesDeal[],
  showLead: (salesLeadId: number) => boolean,
): CalendarNote[] {
  const byId = new Map(allDeals.map((deal) => [deal.id, deal]));
  const shown = new Set(shownDeals.map((deal) => deal.id));
  return notes.flatMap((note) => {
    if (note.type !== 'SCHEDULED') return [];
    const attached = note.salesDealId != null ? byId.get(note.salesDealId) : undefined;
    const deal = attached && attached.salesLeadId === note.card.id ? attached : null;
    if (deal ? !shown.has(deal.id) : !showLead(note.card.id)) return [];
    return [
      {
        id: note.id,
        date: note.date,
        content: note.content || '예정',
        overdue: note.overdue,
        salesLeadId: note.card.id,
        card: note.card,
        deal,
      },
    ];
  });
}

/** 타임라인의 딜 한 줄. 같은 딜의 상품 막대가 겹치면 아래 줄(`lanes`)로 나눠 놓는다. */
export interface TimelineRow {
  deal: SalesDeal;
  lanes: DealPeriod[][];
  notes: CalendarNote[];
}

/**
 * 광고 노출 타임라인(PRD `prd-sales-deal-contract-split.md` 5장). 가로가 날짜, 세로 줄이 딜이다.
 *
 * - 줄은 보이는 기간에 노출 기간이 겹치는 광고 상품이 있는 딜만 만든다(`periods` 는 `dealPeriods` 결과). 가장 이른 노출 시작이
 *   앞이고 같으면 딜 id 순이다. 계약이 없거나 기간 있는 상품이 없는 딜은 줄이 없다.
 * - 한 줄 안에서 상품 막대는 이른 시작부터 겹치지 않는 가장 위 칸(`lanes`)에 놓는다.
 * - 예정 메모는 붙은 딜의 줄이 있으면 그 줄에, 딜이 없거나 그 딜의 줄이 없으면 맨 아래 `리드` 줄(`leadNotes`)에 모은다.
 */
export function timelineRows(
  periods: DealPeriod[],
  notes: CalendarNote[],
): { rows: TimelineRow[]; leadNotes: CalendarNote[] } {
  const rows = new Map<number, TimelineRow>();
  for (const period of periods) {
    const row = rows.get(period.deal.id) ?? { deal: period.deal, lanes: [], notes: [] };
    const lane = row.lanes.find((items) => items.every((item) => item.endDate < period.startDate));
    if (lane) lane.push(period);
    else row.lanes.push([period]);
    rows.set(period.deal.id, row);
  }
  const leadNotes: CalendarNote[] = [];
  for (const note of notes) {
    const row = note.deal ? rows.get(note.deal.id) : undefined;
    if (row) row.notes.push(note);
    else leadNotes.push(note);
  }
  return { rows: [...rows.values()], leadNotes };
}
