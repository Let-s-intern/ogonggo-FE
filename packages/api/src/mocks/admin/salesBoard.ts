import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesBoardAdvertisementPeriodResponse,
  AdminSalesBoardCalendarNoteResponse,
  AdminSalesBoardCalendarResponse,
  AdminSalesBoardCardRefResponse,
  AdminSalesBoardCardResponse,
  AdminSalesBoardContractResponse,
  AdminSalesBoardResponse,
  AdminSalesBoardStageRequest,
  AdminSalesLeadContractResponse,
  AdminSalesTimelineNoteResponse,
} from '../../generated/admin/models';
import { ok } from './paging';
import { changeSalesLeadStage, salesBoardRows, type SalesBoardRow } from './salesLeads';
import { liveOptionsOf, optionRef } from './salesOptions';
import { kstDay, notesOf } from './salesTimeline';

/**
 * 세일즈 보드(`/api/v1/admin/sales-board`, 백엔드 LC-3684, 칸을 단계 옵션으로 LC-3705). 카드는 저장하지 않고 리드 목의 행과
 * 타임라인 메모 목을 읽어 그때그때 묶는다(서버 `AdminSalesBoardService` 와 같다). 그래서 리드 상세·메모에서 바꾼 것이 보드에
 * 바로 보이고, 보드에서 옮긴 단계도 리드 목에 남는다.
 *
 * - 카드 목록은 쪽을 나누지 않는다. `columns` 는 지우지 않은 단계 옵션 전부를 옵션 순서로 담고(카드가 없으면 0), `amount` 는
 *   그 칸 카드의 `contract.amount` 합이다. `cards` 는 마지막 컨택일이 늦은 순(없으면 뒤), 같으면 등록 역순이다.
 * - 필터는 `stageOptionId`·`kind`·`sourceOptionId`·`categoryOptionId`·`managerUserId`·`quarter`·`keyword` 다. `keyword` 는 회사명·이름 부분
 *   일치(대소문자 무시)이고, `quarter`(`2026-Q4`) 는 그 분기에 등록됐거나 그 분기 날짜의 메모(종류 무관)가 있는 카드다.
 *   모양이 틀린 분기는 400 이다.
 * - `scheduledNote` 는 오늘 이후(당일 포함) 가장 이른 예정, 없으면 가장 최근에 지난 예정(`overdue: true`)이다.
 *   `stageEnteredDate` 는 이후 단계가 지금 단계 이름과 같은 마지막 상태변경 메모 날짜, 없으면 등록일이다.
 * - 카드 옮기기는 리드 단계 변경과 같은 함수(`changeSalesLeadStage`)라 상태변경 메모도 똑같이 남고 구분은 그대로다.
 * - 캘린더는 기간 안의 예정·상태변경 메모와, 반려가 아닌 계약 상품 중 게시 기간이 기간과 겹치는 것을 준다. 기간은 62일까지다.
 *
 * 리드 목의 계약에는 상품(게시 기간)과 신청 경로가 없다. 카드의 계약 기간·광고 항목 수와 캘린더의 광고 기간 막대를 목에서도
 * 보려고 계약 id 별 상품과 신청 경로를 여기 따로 둔다. 없는 계약은 상품 0개, 광고 신청이다.
 */

type ContractSource = AdminSalesBoardContractResponse['source'];

interface ProductSeed {
  productName: string;
  /** 게시 기간. 오늘 기준 며칠 뒤(음수는 앞)인지. 비우면 기간을 아직 정하지 않은 상품이다. */
  period?: [start: number, end: number];
}

/** 계약 id(리드 목 `seedContracts`) 별 상품. 반려 계약(37)도 하나 두어 캘린더에서 빠지는지 본다. */
const PRODUCT_SEEDS: Record<number, ProductSeed[]> = {
  31: [
    { productName: '메인 배너', period: [7, 37] },
    { productName: '추천 공고', period: [7, 21] },
  ],
  22: [
    { productName: '메인 배너', period: [-55, -25] },
    { productName: '추천 공고', period: [-55, -41] },
  ],
  33: [{ productName: '추천 공고', period: [3, 17] }],
  37: [{ productName: '추천 공고', period: [0, 14] }],
  24: [{ productName: '추천 공고', period: [-35, -5] }],
  41: [{ productName: '메인 배너' }],
  35: [{ productName: '뉴스레터', period: [10, 24] }],
  26: [
    { productName: '메인 배너', period: [-45, -15] },
    { productName: '뉴스레터', period: [-10, 20] },
  ],
  29: [{ productName: '추천 공고', period: [-65, -35] }],
};

/** 비즈니스 공고 등록으로 들어온 계약. 나머지는 광고 신청이다. */
const COMPANY_POSTING_CONTRACTS = new Set([33, 43]);

interface Product {
  contractProductId: number;
  productName: string;
  startDate?: string;
  endDate?: string;
}

/** 상품 id 는 시드 순서대로 101 부터다. 오늘 기준 날짜라 부를 때마다 만든다. */
function productsOf(contractId: number): Product[] {
  let nextId = 101;
  for (const [id, seeds] of Object.entries(PRODUCT_SEEDS)) {
    if (Number(id) === contractId) {
      return seeds.map((seed, index) => ({
        contractProductId: nextId + index,
        productName: seed.productName,
        startDate: seed.period ? kstDay(seed.period[0]) : undefined,
        endDate: seed.period ? kstDay(seed.period[1]) : undefined,
      }));
    }
    nextId += seeds.length;
  }
  return [];
}

const sourceOf = (contractId: number): ContractSource =>
  COMPANY_POSTING_CONTRACTS.has(contractId) ? 'COMPANY_POSTING' : 'APPLICATION_FORM';

const liveContracts = (row: SalesBoardRow) =>
  row.contracts.filter((contract) => contract.status !== 'REJECTED');

/** 반려가 아닌 가장 최근 계약. 금액은 결제 금액, 없으면 예산이다. */
function contractOf(
  row: SalesBoardRow,
  today: string,
): AdminSalesBoardContractResponse | undefined {
  const contract = liveContracts(row)[0];
  if (!contract) return undefined;
  const products = productsOf(contract.contractId);
  const starts = products.flatMap((product) => product.startDate ?? []).sort();
  const ends = products.flatMap((product) => product.endDate ?? []).sort();
  return {
    contractId: contract.contractId,
    recruitmentTitle: contract.recruitmentTitle,
    status: contract.status,
    source: sourceOf(contract.contractId),
    amount: contract.paymentAmount ?? contract.budgetAmount ?? absentFor(row.id),
    amountConfirmed: contract.paymentAmount != null,
    startDate: starts[0] ?? absentFor(row.id),
    endDate: ends.at(-1) ?? absentFor(row.id),
    productCount: products.length,
    endedProductCount: products.filter((product) => product.endDate && product.endDate < today)
      .length,
  };
}

/** 단계 옵션은 쓰는 행이 있으면 지울 수 없어 늘 찾는다. */
const stageOf = (row: SalesBoardRow) =>
  optionRef(row.stageOptionId) ?? { id: row.stageOptionId, name: '' };

const refOf = (row: SalesBoardRow): AdminSalesBoardCardRefResponse => ({
  id: row.id,
  kind: row.kind,
  companyName: row.companyName,
  name: row.name,
  stage: stageOf(row),
});

/**
 * 없는 값. 서버는 `null` 로 주지만 생성 타입은 `undefined` 만 적는다. 화면이 둘 다 견디는지 보려고 짝수 id 카드는 `null`,
 * 홀수 id 카드는 빈 칸(`undefined`)으로 준다. 실제 서버 응답에는 `undefined` 가 없다(합성 데이터).
 */
const absentFor = (id: number) => (id % 2 === 0 ? (null as never) : undefined);

/** 행과 그 메모(날짜 늦은 순, 같은 날은 나중에 쓴 것부터)로 카드 하나를 만든다. */
function cardOf(row: SalesBoardRow, today: string): AdminSalesBoardCardResponse {
  const absent = absentFor(row.id);
  const notes = notesOf(row.id);
  const stage = stageOf(row);
  const scheduled = notes.filter((note) => note.type === 'SCHEDULED');
  const upcoming = scheduled
    .filter((note) => note.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)[0];
  // 다가올 예정이 없으면 남은 예정은 모두 지난 것이고, 늦은 순이라 첫 번째가 가장 최근에 지난 예정이다.
  const scheduledNote = upcoming ?? scheduled[0];
  const latest = notes[0];
  return {
    kind: row.kind,
    id: row.id,
    companyName: row.companyName,
    name: row.name ?? absent,
    title: row.title ?? absent,
    stage,
    source: optionRef(row.sourceOptionId) ?? absent,
    category: optionRef(row.categoryOptionId) ?? absent,
    manager: row.manager ?? absent,
    memberLinked: row.memberLinked,
    latestNote: latest
      ? {
          id: latest.id,
          type: latest.type,
          date: latest.date,
          content: latest.content ?? absent,
        }
      : absent,
    recordCount: notes.filter((note) => note.type === 'RECORD').length,
    lastContactedDate: latest?.date ?? absent,
    scheduledNote: scheduledNote
      ? {
          id: scheduledNote.id,
          date: scheduledNote.date,
          content: scheduledNote.content ?? absent,
          overdue: scheduledNote.date < today,
        }
      : absent,
    stageEnteredDate:
      notes.find((note) => note.type === 'STAGE_CHANGE' && note.toStage === stage.name)?.date ??
      row.registeredAt.slice(0, 10),
    contract: contractOf(row, today) ?? absent,
    registeredAt: row.registeredAt,
  };
}

const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

/** 빈 값은 보내지 않은 것과 같다. */
const param = (url: URL, name: string) => url.searchParams.get(name)?.trim() || undefined;

/** `2026-Q4` → 그 분기의 첫날과 다음 분기 첫날(`YYYY-MM-DD`). 모양이 틀리면 undefined. */
function quarterRange(text: string): [start: string, end: string] | undefined {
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

/** 칸반·목록·캘린더가 같이 쓰는 필터. 문제가 있으면 오류 응답을 준다. */
function filterRows(url: URL): SalesBoardRow[] | Response {
  const stageOptionId = param(url, 'stageOptionId');
  const kind = param(url, 'kind');
  const sourceOptionId = param(url, 'sourceOptionId');
  const categoryOptionId = param(url, 'categoryOptionId');
  const managerUserId = param(url, 'managerUserId');
  const keyword = param(url, 'keyword')?.toLowerCase();
  const quarterText = param(url, 'quarter');
  if (kind && kind !== 'LEAD' && kind !== 'CUSTOMER') {
    return badRequest('[kind] 고를 수 없는 값입니다.');
  }
  const quarter = quarterText ? quarterRange(quarterText) : undefined;
  if (quarterText && !quarter) return badRequest("[quarter] '2026-Q4' 모양이어야 합니다.");
  const inQuarter = (date: string) => !quarter || (date >= quarter[0] && date < quarter[1]);
  return salesBoardRows()
    .filter((row) => !stageOptionId || row.stageOptionId === Number(stageOptionId))
    .filter((row) => !kind || row.kind === kind)
    .filter((row) => !sourceOptionId || row.sourceOptionId === Number(sourceOptionId))
    .filter((row) => !categoryOptionId || row.categoryOptionId === Number(categoryOptionId))
    .filter((row) => !managerUserId || row.managerUserId === Number(managerUserId))
    .filter(
      (row) =>
        !keyword ||
        [row.companyName, row.name ?? ''].some((text) => text.toLowerCase().includes(keyword)),
    )
    .filter(
      (row) =>
        !quarter ||
        inQuarter(row.registeredAt.slice(0, 10)) ||
        notesOf(row.id).some((note) => inQuarter(note.date)),
    );
}

/** 마지막 컨택일이 늦은 순(없으면 뒤), 같으면 등록 역순. */
const compareCards = (a: AdminSalesBoardCardResponse, b: AdminSalesBoardCardResponse) => {
  if (a.lastContactedDate !== b.lastContactedDate) {
    if (!a.lastContactedDate) return 1;
    if (!b.lastContactedDate) return -1;
    return b.lastContactedDate.localeCompare(a.lastContactedDate);
  }
  return b.registeredAt.localeCompare(a.registeredAt) || b.id - a.id;
};

const MAX_CALENDAR_DAYS = 62;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CALENDAR_NOTE_TYPES = new Set<AdminSalesTimelineNoteResponse['type']>([
  'SCHEDULED',
  'STAGE_CHANGE',
]);

function periodsOf(
  row: SalesBoardRow,
  contract: AdminSalesLeadContractResponse,
  from: string,
  to: string,
): AdminSalesBoardAdvertisementPeriodResponse[] {
  return productsOf(contract.contractId).flatMap((product) => {
    const { startDate, endDate } = product;
    if (!startDate || !endDate || endDate < from || startDate > to) return [];
    return [
      {
        contractId: contract.contractId,
        contractProductId: product.contractProductId,
        productName: product.productName,
        recruitmentTitle: contract.recruitmentTitle,
        contractStatus: contract.status,
        startDate,
        endDate,
        card: refOf(row),
      },
    ];
  });
}

export const salesBoardHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-board/cards', ({ request }) => {
    const rows = filterRows(new URL(request.url));
    if (rows instanceof Response) return rows;
    const today = kstDay(0);
    const cards = rows.map((row) => cardOf(row, today)).sort(compareCards);
    const board: AdminSalesBoardResponse = {
      total: cards.length,
      columns: liveOptionsOf('STAGE').map((option) => {
        const inColumn = cards.filter((card) => card.stage.id === option.id);
        return {
          stageOptionId: option.id,
          name: option.name,
          fixedFirst: option.fixedFirst,
          count: inColumn.length,
          amount: inColumn.reduce((sum, card) => sum + (card.contract?.amount ?? 0), 0),
        };
      }),
      cards,
    };
    return HttpResponse.json(ok(board));
  }),

  http.patch('*/api/v1/admin/sales-board/cards/:salesLeadId/stage', async ({ params, request }) => {
    const salesLeadId = Number(params.salesLeadId);
    const body = (await request.json()) as AdminSalesBoardStageRequest;
    const failed = changeSalesLeadStage(salesLeadId, body);
    if (failed) return failed;
    const row = salesBoardRows().find((item) => item.id === salesLeadId);
    // changeSalesLeadStage 가 행이 없으면 404 를 이미 줬다.
    return HttpResponse.json(ok(row ? cardOf(row, kstDay(0)) : null));
  }),

  http.get('*/api/v1/admin/sales-board/calendar', ({ request }) => {
    const url = new URL(request.url);
    const from = param(url, 'from');
    const to = param(url, 'to');
    if (!from || !DATE_PATTERN.test(from)) return badRequest('[from] 날짜가 필요합니다.');
    if (!to || !DATE_PATTERN.test(to)) return badRequest('[to] 날짜가 필요합니다.');
    if (to < from) return badRequest('[to] from보다 앞일 수 없습니다.');
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    if (days >= MAX_CALENDAR_DAYS) {
      return badRequest(`[to] 기간은 ${MAX_CALENDAR_DAYS}일까지 조회할 수 있습니다.`);
    }
    const rows = filterRows(url);
    if (rows instanceof Response) return rows;
    const today = kstDay(0);
    const notes: AdminSalesBoardCalendarNoteResponse[] = rows
      .flatMap((row) =>
        notesOf(row.id)
          .filter(
            (note) => CALENDAR_NOTE_TYPES.has(note.type) && note.date >= from && note.date <= to,
          )
          .map((note) => ({
            id: note.id,
            type: note.type,
            date: note.date,
            content: note.content,
            fromStage: note.fromStage,
            toStage: note.toStage,
            overdue: note.type === 'SCHEDULED' && note.date < today,
            card: refOf(row),
          })),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const advertisementPeriods = rows
      .flatMap((row) =>
        liveContracts(row).flatMap((contract) => periodsOf(row, contract, from, to)),
      )
      .sort(
        (a, b) =>
          a.startDate.localeCompare(b.startDate) || a.contractProductId - b.contractProductId,
      );
    const calendar: AdminSalesBoardCalendarResponse = { notes, advertisementPeriods };
    return HttpResponse.json(ok(calendar));
  }),
];
