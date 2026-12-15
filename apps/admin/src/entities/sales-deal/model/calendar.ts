import type { SalesDeal } from './types';

/**
 * 세일즈 보드 캘린더의 딜 계산(PRD `prd-sales-deal-board.md` 5장). React 를 쓰지 않는 순수 함수라 노드에서 바로 돌려 본다.
 *
 * - 광고 노출 기간: 딜에 연결한 계약의 광고 상품마다 노출 시작일~종료일을 막대로 그린다. 한쪽만 있으면 그날 하루 막대다. 둘 다
 *   없으면 그리지 않는다. 종료일이 시작일보다 앞이면 둘을 바꿔 그린다.
 * - 메모: 예정·딜 변경·기록을 그린다(2026-12-15 사용자, 리드 단계 변경은 그리지 않는다). 붙은 딜이 있으면 딜 이름으로, 없으면
 *   리드 이름으로 보인다. 붙은 딜이 지워졌거나 다른 리드로 옮겨졌으면 딜이 없는 메모로 본다.
 * - 무엇을 보일지는 범례에서 켜고 끄고, 딜 표 문서의 `view.calendar` 에 팀 공용으로 저장한다(`parseCalendarSettings`).
 */

/** 캘린더에서 켜고 끄는 층. 메모 종류(`type`) 셋과 광고 노출 막대다. 범례 순서다. */
export const CALENDAR_LAYERS = ['SCHEDULED', 'DEAL_CHANGE', 'RECORD', 'ADVERTISEMENT'] as const;
export type CalendarLayer = (typeof CALENDAR_LAYERS)[number];
export type CalendarNoteType = Exclude<CalendarLayer, 'ADVERTISEMENT'>;

export interface CalendarSettings {
  /** 숨긴 층. */
  hidden: CalendarLayer[];
}

/** 저장한 설정이 없을 때. 기록은 많아 예정 메모를 `+N건` 뒤로 밀어내므로 꺼 둔다. */
const DEFAULT_HIDDEN: CalendarLayer[] = ['RECORD'];

const isLayer = (value: unknown): value is CalendarLayer =>
  (CALENDAR_LAYERS as readonly unknown[]).includes(value);

/** 딜 표 문서의 `view.calendar` 를 읽는다. 없거나 모양이 틀리면 기본값(기록만 숨김)이다. */
export function parseCalendarSettings(raw: unknown): CalendarSettings {
  const hidden = (raw as { hidden?: unknown } | undefined)?.hidden;
  return { hidden: Array.isArray(hidden) ? hidden.filter(isLayer) : DEFAULT_HIDDEN };
}

/** 하루 칸 안의 차례. 접혀도 예정이 먼저 보이게 예정, 딜 변경, 기록 순이다. */
const NOTE_RANK: Record<CalendarNoteType, number> = { SCHEDULED: 0, DEAL_CHANGE: 1, RECORD: 2 };

const isNoteType = (value: string): value is CalendarNoteType => value in NOTE_RANK;

/** 캘린더 API 의 메모에서 이 계산이 읽는 값. 서버는 없는 값을 `null` 로 준다. */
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
  type: CalendarNoteType;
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
 * 캘린더에 그릴 메모. 예정·딜 변경·기록 중 `hidden` 에 없는 종류만 남기고, 날짜 순에 같은 날이면 `NOTE_RANK` 순이다.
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
  hidden: readonly CalendarLayer[] = [],
): CalendarNote[] {
  const byId = new Map(allDeals.map((deal) => [deal.id, deal]));
  const shown = new Set(shownDeals.map((deal) => deal.id));
  const picked = notes.flatMap((note) => {
    const { type } = note;
    if (!isNoteType(type) || hidden.includes(type)) return [];
    const attached = note.salesDealId != null ? byId.get(note.salesDealId) : undefined;
    const deal = attached && attached.salesLeadId === note.card.id ? attached : null;
    if (deal ? !shown.has(deal.id) : !showLead(note.card.id)) return [];
    return [
      {
        id: note.id,
        type,
        date: note.date,
        content: note.content || (type === 'SCHEDULED' ? '예정' : '내용 없음'),
        overdue: note.overdue,
        salesLeadId: note.card.id,
        card: note.card,
        deal,
      },
    ];
  });
  return picked.sort(
    (a, b) => a.date.localeCompare(b.date) || NOTE_RANK[a.type] - NOTE_RANK[b.type],
  );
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
