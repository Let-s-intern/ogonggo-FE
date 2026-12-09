import { http, HttpResponse, type HttpHandler } from 'msw';
import type { AdminSalesBoardTableResponse } from '../../generated/admin/models';
import { advertisementStore } from '../fixtures/advertisement-exposures';
import { ok } from './paging';
import { salesBoardRows } from './salesLeads';
import { badRequest, invalidValues, isCalendarDate, isRecord, readTable } from './salesTable';

/**
 * 세일즈 매출 기록(백엔드 없음, 이 목이 계약 초안이다). 매출 기록 한 건은 리드·고객사 행(`salesLeadId`) 하나에 붙은 결제
 * 한 건이다. 옛 세일즈 대시보드의 딜을 옮겨 오는 곳이기도 하다.
 *
 * 종류(`kind`)
 * - `AD_PRODUCT` 오공고 광고상품 결제. 광고 계약 하나(`advertisementContractId`)를 가리키고, 금액은 그 계약의 `paymentAmount`
 *   를 읽는다(저장하지 않는다). 한 계약은 매출 기록 하나에만 붙는다.
 * - `OTHER` 기타 결제. 금액을 직접 적는다. 옛 딜 id 는 `legacyId` 에 둔다.
 * 종류는 만들 때 정하고 바꾸지 않는다.
 *
 * 상태(`status`)는 옛 대시보드의 딜 상태 그대로다. 매출로 세는 상태는 `IN_PROGRESS`·`AD_DONE`·`REPORT_DONE`·`DONE` 이다
 * (집계는 화면이 한다).
 *
 * 경로
 * - `GET /api/v1/admin/sales-revenues` → `{ revenues }` 전부. 지운 리드·고객사에 붙은 기록은 빠진다. 거르기는 화면이 한다.
 * - `POST /api/v1/admin/sales-revenues` → 만든 행. `kind`·`salesLeadId`·`name` 필수.
 * - `PATCH /api/v1/admin/sales-revenues/{id}` → 바꾼 행. 보낸 고정 칸만 바꾼다. `kind` 는 받지 않고, `AD_PRODUCT` 의 `amount` 는
 *   400 이다.
 * - `PATCH /api/v1/admin/sales-revenues/{id}/custom-fields` `{ values }` → `{ salesRevenueId, customFields }`. 리드와 같은 합치기
 *   규칙이다(키는 매출 표 문서의 속성 id, `null` 은 지우기, 하나라도 틀리면 아무것도 바꾸지 않음).
 * - `POST /api/v1/admin/sales-revenues/deletions` `{ salesRevenueIds }` → `{ deletedCount, skippedCount }`. 500건까지.
 * - `DELETE /api/v1/admin/sales-revenues/{id}` → `null`.
 * - `GET·PUT /api/v1/admin/sales-revenues/table` → 매출 표 문서. 리드 표 문서(`./salesTable.ts`)와 모양·검사가 같다.
 *
 * 검사 실패는 400 `BAD_REQUEST`(`[field] reason`), 없는 매출 기록·리드·계약은 404 다. 같은 계약을 두 번 붙이면 400
 * `SALES_REVENUE_CONTRACT_TAKEN` 이다.
 */

export type SalesRevenueKind = 'AD_PRODUCT' | 'OTHER';

/** 옛 대시보드 `DEAL_STATUS` 의 순서. */
export const SALES_REVENUE_STATUSES = [
  'NOT_STARTED',
  'DISCUSSING',
  'IN_PROGRESS',
  'AD_DONE',
  'REPORT_DONE',
  'DONE',
  'DROP',
  'FAIL',
] as const;

export type SalesRevenueStatus = (typeof SALES_REVENUE_STATUSES)[number];

/** 목록 한 줄(계약 초안). 없는 값은 `null` 이다. */
export interface AdminSalesRevenueResponse {
  id: number;
  kind: SalesRevenueKind;
  salesLeadId: number;
  salesLead: { id: number; kind: 'LEAD' | 'CUSTOMER'; companyName: string; name: string | null };
  advertisementContractId: number | null;
  advertisementContract: {
    id: number;
    recruitmentTitle: string;
    status: string;
    paymentAmount: number | null;
  } | null;
  name: string;
  /** `OTHER` 는 적은 값, `AD_PRODUCT` 는 계약의 결제 금액(없으면 `null`). */
  amount: number | null;
  status: SalesRevenueStatus;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: Record<string, unknown>;
  createdAt: string;
}

interface Stored {
  id: number;
  kind: SalesRevenueKind;
  salesLeadId: number;
  advertisementContractId: number | null;
  name: string;
  /** `OTHER` 만 쓴다. */
  amount: number | null;
  status: SalesRevenueStatus;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: Record<string, unknown>;
  createdAt: string;
}

const NAME_MAX = 200;
const MEMO_MAX = 2000;
const LEGACY_ID_MAX = 100;
const MAX_PER_DELETE = 500;
const KINDS: readonly string[] = ['AD_PRODUCT', 'OTHER'];

const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);

const TYPE = 'c_type';
const SEGMENT = 'c_segment';
const PAID = 'c_paid';
const INVOICE = 'c_invoice';

/** 옛 대시보드의 유형·구분·결제 여부·계산서 상태를 사용자 속성으로 심는다. */
function seedTable(): AdminSalesBoardTableResponse {
  return {
    properties: [
      {
        id: TYPE,
        name: '유형',
        type: 'SELECT',
        options: [
          { id: 'o_ad_edu', name: '광고대행(교육)' },
          { id: 'o_ad_job', name: '광고대행(채용공고)' },
          { id: 'o_edu', name: '취업 교육' },
          { id: 'o_hire', name: '채용 연계' },
          { id: 'o_ad', name: '광고 대행' },
        ],
      },
      {
        id: SEGMENT,
        name: '구분',
        type: 'SELECT',
        options: [
          { id: 'o_b2b', name: 'B2B' },
          { id: 'o_b2u', name: 'B2U' },
        ],
      },
      { id: PAID, name: '결제 여부', type: 'CHECKBOX', options: [] },
      {
        id: INVOICE,
        name: '계산서 상태',
        type: 'SELECT',
        options: [
          { id: 'o_planned', name: '예정' },
          { id: 'o_issued', name: '완료' },
          { id: 'o_card', name: '카드 결제' },
        ],
      },
    ],
    view: {},
  };
}

type SeedRow = [
  salesLeadId: number,
  name: string,
  amount: number | null,
  status: SalesRevenueStatus,
  period: [string, string] | null,
  type: string,
  segment: string,
  paid: boolean,
  invoice: string | null,
];

/** 기타 결제. 회사·이름은 리드 목 행을 가리켜 그 행의 것을 쓴다. */
const OTHER_SEED: SeedRow[] = [
  [
    3,
    '취업 특강 6월',
    1_200_000,
    'DONE',
    ['2026-06-10', '2026-06-10'],
    'o_edu',
    'o_b2u',
    true,
    'o_issued',
  ],
  [
    3,
    '부트캠프 모집 광고 대행',
    3_000_000,
    'REPORT_DONE',
    ['2026-07-01', '2026-07-31'],
    'o_ad_edu',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    4,
    '채용공고 광고 대행 7월',
    1_500_000,
    'AD_DONE',
    ['2026-07-15', '2026-08-14'],
    'o_ad_job',
    'o_b2b',
    true,
    'o_card',
  ],
  [
    4,
    '채용 연계 프로그램',
    4_500_000,
    'IN_PROGRESS',
    ['2026-09-01', '2026-11-30'],
    'o_hire',
    'o_b2b',
    false,
    'o_planned',
  ],
  [
    7,
    '하반기 공채 홍보',
    2_200_000,
    'DONE',
    ['2026-08-01', '2026-08-31'],
    'o_ad_job',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    7,
    '인턴 모집 광고',
    800_000,
    'DISCUSSING',
    ['2026-12-01', '2026-12-20'],
    'o_ad_job',
    'o_b2b',
    false,
    null,
  ],
  [
    9,
    '취업 교육 위탁 1차',
    6_000_000,
    'DONE',
    ['2026-06-15', '2026-08-15'],
    'o_edu',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    9,
    '취업 교육 위탁 2차',
    6_000_000,
    'IN_PROGRESS',
    ['2026-10-01', '2026-12-15'],
    'o_edu',
    'o_b2b',
    false,
    'o_planned',
  ],
  [
    9,
    '수료생 채용 연계',
    1_800_000,
    'NOT_STARTED',
    ['2026-12-10', '2026-12-31'],
    'o_hire',
    'o_b2b',
    false,
    null,
  ],
  [
    11,
    '개발 부트캠프 광고 대행',
    2_500_000,
    'AD_DONE',
    ['2026-09-10', '2026-10-10'],
    'o_ad_edu',
    'o_b2b',
    true,
    'o_card',
  ],
  [
    11,
    '겨울 특강 홍보',
    900_000,
    'DROP',
    ['2026-11-01', '2026-11-30'],
    'o_ad',
    'o_b2b',
    false,
    null,
  ],
  [
    12,
    '자소서 특강',
    300_000,
    'DONE',
    ['2026-07-20', '2026-07-20'],
    'o_edu',
    'o_b2u',
    true,
    'o_card',
  ],
  [
    12,
    '면접 코칭 패키지',
    1_100_000,
    'REPORT_DONE',
    ['2026-10-05', '2026-10-25'],
    'o_edu',
    'o_b2u',
    true,
    'o_issued',
  ],
  [
    13,
    '러닝랩 광고 대행',
    1_700_000,
    'FAIL',
    ['2026-08-20', '2026-09-20'],
    'o_ad',
    'o_b2b',
    false,
    null,
  ],
  [13, '연말 채용 박람회 홍보', 2_000_000, 'DISCUSSING', null, 'o_ad', 'o_b2b', false, null],
  [
    1,
    '인재 추천 수수료',
    3_500_000,
    'IN_PROGRESS',
    ['2026-11-01', '2026-12-31'],
    'o_hire',
    'o_b2b',
    false,
    'o_planned',
  ],
];

/** 광고상품 결제. 광고 계약 목(`../fixtures/advertisement-contracts.ts`)의 id 를 가리킨다. 금액은 계약에서 읽는다. */
const AD_PRODUCT_SEED: [
  salesLeadId: number,
  contractId: number,
  name: string,
  status: SalesRevenueStatus,
  period: [string, string],
  paid: boolean,
][] = [
  [1, 1, '공고 상세 배너 11월', 'AD_DONE', ['2026-11-05', '2026-11-18'], true],
  [1, 4, '비즈니스 공고 등록', 'DONE', ['2026-11-03', '2026-11-30'], true],
  [3, 2, '부트캠프 배너와 인스타 광고', 'DISCUSSING', ['2026-12-01', '2026-12-31'], false],
];

function seed(): Stored[] {
  const rows: Stored[] = [];
  const createdAt = (index: number) =>
    `2026-${String(6 + (index % 6)).padStart(2, '0')}-0${1 + (index % 9)}T10:00:00`;
  for (const [
    salesLeadId,
    name,
    amount,
    status,
    period,
    type,
    segment,
    paid,
    invoice,
  ] of OTHER_SEED) {
    rows.push({
      id: rows.length + 1,
      kind: 'OTHER',
      salesLeadId,
      advertisementContractId: null,
      name,
      amount,
      status,
      periodStartDate: period?.[0] ?? null,
      periodEndDate: period?.[1] ?? null,
      memo: null,
      legacyId: `deal-${String(rows.length + 1).padStart(3, '0')}`,
      customFields: {
        [TYPE]: type,
        [SEGMENT]: segment,
        [PAID]: paid,
        ...(invoice ? { [INVOICE]: invoice } : {}),
      },
      createdAt: createdAt(rows.length),
    });
  }
  for (const [salesLeadId, contractId, name, status, period, paid] of AD_PRODUCT_SEED) {
    rows.push({
      id: rows.length + 1,
      kind: 'AD_PRODUCT',
      salesLeadId,
      advertisementContractId: contractId,
      name,
      amount: null,
      status,
      periodStartDate: period[0],
      periodEndDate: period[1],
      memo: null,
      legacyId: null,
      customFields: { [TYPE]: 'o_ad_job', [SEGMENT]: 'o_b2b', [PAID]: paid },
      createdAt: createdAt(rows.length),
    });
  }
  return rows;
}

let state = { table: seedTable(), rows: seed() };

const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const revenueNotFound = () =>
  error(404, 'SALES_REVENUE_NOT_FOUND', '매출 기록을 찾을 수 없습니다.');
const leadNotFound = () => error(404, 'SALES_LEAD_NOT_FOUND', '리드·고객사를 찾을 수 없습니다.');
const contractNotFound = () =>
  error(404, 'ADVERTISEMENT_CONTRACT_NOT_FOUND', '광고 계약을 찾을 수 없습니다.');
const contractTaken = () =>
  error(400, 'SALES_REVENUE_CONTRACT_TAKEN', '이미 다른 매출 기록에 붙은 광고 계약입니다.');

const contractOf = (id: number | null) =>
  id === null ? undefined : advertisementStore.contracts.find((contract) => contract.id === id);
const leadsById = () => new Map(salesBoardRows().map((row) => [row.id, row]));

function toResponse(
  row: Stored,
  leads: ReturnType<typeof leadsById>,
): AdminSalesRevenueResponse | null {
  const lead = leads.get(row.salesLeadId);
  if (!lead) return null;
  const contract = contractOf(row.advertisementContractId);
  const paymentAmount = contract?.paymentAmount ?? null;
  return {
    id: row.id,
    kind: row.kind,
    salesLeadId: row.salesLeadId,
    salesLead: {
      id: lead.id,
      kind: lead.kind,
      companyName: lead.companyName,
      name: lead.name ?? null,
    },
    advertisementContractId: row.advertisementContractId,
    advertisementContract: contract
      ? {
          id: contract.id,
          recruitmentTitle: contract.recruitmentTitle,
          status: contract.status,
          paymentAmount,
        }
      : null,
    name: row.name,
    amount: row.kind === 'AD_PRODUCT' ? paymentAmount : row.amount,
    status: row.status,
    periodStartDate: row.periodStartDate,
    periodEndDate: row.periodEndDate,
    memo: row.memo,
    legacyId: row.legacyId,
    customFields: { ...row.customFields },
    createdAt: row.createdAt,
  };
}

const respond = (row: Stored) => HttpResponse.json(ok(toResponse(row, leadsById())));

const findRow = (raw: unknown) => state.rows.find((row) => row.id === Number(raw));

/** 칸 하나의 값 검사. 맞으면 저장할 값, 틀리면 `Invalid`. `undefined` 는 보내지 않은 칸이다. */
type Read<T> = { value: T } | { field: string; reason: string };

function readText(
  field: string,
  raw: unknown,
  max: number,
  required: boolean,
): Read<string | null> {
  if (raw === null || raw === undefined) {
    return required ? { field, reason: '비울 수 없습니다.' } : { value: null };
  }
  if (typeof raw !== 'string') return { field, reason: '글자여야 합니다.' };
  const trimmed = raw.trim();
  if (required && !trimmed) return { field, reason: '비울 수 없습니다.' };
  if (trimmed.length > max) return { field, reason: `${max}자 이하여야 합니다.` };
  return { value: trimmed || null };
}

function readDate(field: string, raw: unknown): Read<string | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'string' || !isCalendarDate(raw)) {
    return { field, reason: 'YYYY-MM-DD 날짜여야 합니다.' };
  }
  return { value: raw };
}

function readAmount(raw: unknown): Read<number | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    return { field: 'amount', reason: '0 이상의 정수이거나 null 이어야 합니다.' };
  }
  return { value: raw };
}

function readStatus(raw: unknown): Read<SalesRevenueStatus> {
  if (typeof raw !== 'string' || !(SALES_REVENUE_STATUSES as readonly string[]).includes(raw)) {
    return { field: 'status', reason: `${String(raw)}는 고를 수 없는 값입니다.` };
  }
  return { value: raw as SalesRevenueStatus };
}

/** 고정 칸 검사. 보낸 칸만 본다. 처음 어긴 칸의 응답, 또는 바꿀 칸들을 준다. */
function readFields(body: Record<string, unknown>): Response | Partial<Stored> {
  const fields: Partial<Stored> = {};
  const checks: [keyof Stored, () => Read<unknown>][] = [
    ['name', () => readText('name', body.name, NAME_MAX, true)],
    ['amount', () => readAmount(body.amount)],
    ['status', () => readStatus(body.status)],
    ['periodStartDate', () => readDate('periodStartDate', body.periodStartDate)],
    ['periodEndDate', () => readDate('periodEndDate', body.periodEndDate)],
    ['memo', () => readText('memo', body.memo, MEMO_MAX, false)],
    ['legacyId', () => readText('legacyId', body.legacyId, LEGACY_ID_MAX, false)],
  ];
  for (const [key, check] of checks) {
    if (!(key in body)) continue;
    const read = check();
    if ('field' in read) return badRequest(read.field, read.reason);
    Object.assign(fields, { [key]: read.value });
  }
  return fields;
}

/** 기간 끝이 시작보다 앞이면 400. */
function invalidPeriod(row: Pick<Stored, 'periodStartDate' | 'periodEndDate'>) {
  return row.periodStartDate && row.periodEndDate && row.periodEndDate < row.periodStartDate
    ? badRequest('periodEndDate', '기간 종료일은 시작일보다 앞일 수 없습니다.')
    : undefined;
}

/** 이 계약을 다른 매출 기록이 이미 쓰는지. */
const takenBy = (contractId: number, exceptId?: number) =>
  state.rows.some((row) => row.advertisementContractId === contractId && row.id !== exceptId);

const readJson = async (request: Request): Promise<unknown> => request.json().catch(() => null);

export const salesRevenueHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-revenues/table', () => HttpResponse.json(ok(state.table))),

  http.put('*/api/v1/admin/sales-revenues/table', async ({ request }) => {
    const table = readTable(await readJson(request));
    if ('field' in table) return badRequest(table.field, table.reason);
    state.table = table;
    return HttpResponse.json(ok(state.table));
  }),

  http.post('*/api/v1/admin/sales-revenues/deletions', async ({ request }) => {
    const body = await readJson(request);
    const ids = isRecord(body) ? body.salesRevenueIds : undefined;
    if (!Array.isArray(ids) || ids.length === 0) {
      return badRequest('salesRevenueIds', '비울 수 없습니다.');
    }
    if (ids.length > MAX_PER_DELETE) {
      return badRequest('salesRevenueIds', `한 번에 ${MAX_PER_DELETE}건까지입니다.`);
    }
    let deletedCount = 0;
    let skippedCount = 0;
    for (const id of new Set(ids)) {
      const before = state.rows.length;
      state.rows = state.rows.filter((row) => row.id !== id);
      if (state.rows.length < before) deletedCount += 1;
      else skippedCount += 1;
    }
    return HttpResponse.json(ok({ deletedCount, skippedCount }));
  }),

  http.get('*/api/v1/admin/sales-revenues', () => {
    const leads = leadsById();
    const revenues = state.rows.flatMap((row) => toResponse(row, leads) ?? []);
    return HttpResponse.json(ok({ revenues }));
  }),

  http.post('*/api/v1/admin/sales-revenues', async ({ request }) => {
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const { kind, salesLeadId, advertisementContractId } = body;
    if (typeof kind !== 'string' || !KINDS.includes(kind)) {
      return badRequest('kind', `${String(kind)}는 고를 수 없는 값입니다.`);
    }
    if (!('name' in body)) return badRequest('name', '비울 수 없습니다.');
    if (typeof salesLeadId !== 'number') return badRequest('salesLeadId', '비울 수 없습니다.');
    if (!leadsById().has(salesLeadId)) return leadNotFound();
    const fields = readFields(body);
    if (fields instanceof Response) return fields;
    let contractId: number | null = null;
    if (kind === 'AD_PRODUCT') {
      if (typeof advertisementContractId !== 'number') {
        return badRequest('advertisementContractId', '광고상품 결제는 광고 계약이 있어야 합니다.');
      }
      if (fields.amount != null) {
        return badRequest('amount', '광고상품 결제의 금액은 계약의 결제 금액을 읽습니다.');
      }
      if (!contractOf(advertisementContractId)) return contractNotFound();
      if (takenBy(advertisementContractId)) return contractTaken();
      contractId = advertisementContractId;
    } else if (advertisementContractId != null) {
      return badRequest('advertisementContractId', '기타 결제는 광고 계약을 붙이지 않습니다.');
    }
    const customFields = isRecord(body.customFields) ? body.customFields : {};
    const invalid = invalidValues(state.table.properties, customFields);
    if (invalid)
      return badRequest(`customFields.${invalid.field.slice('values.'.length)}`, invalid.reason);
    const row: Stored = {
      id: Math.max(0, ...state.rows.map((item) => item.id)) + 1,
      kind: kind as SalesRevenueKind,
      salesLeadId,
      advertisementContractId: contractId,
      name: fields.name ?? '',
      amount: kind === 'OTHER' ? (fields.amount ?? null) : null,
      status: fields.status ?? 'NOT_STARTED',
      periodStartDate: fields.periodStartDate ?? null,
      periodEndDate: fields.periodEndDate ?? null,
      memo: fields.memo ?? null,
      legacyId: fields.legacyId ?? null,
      customFields: Object.fromEntries(
        Object.entries(customFields).filter(([, value]) => value !== null),
      ),
      createdAt: kstNow(),
    };
    const period = invalidPeriod(row);
    if (period) return period;
    state.rows.push(row);
    return respond(row);
  }),

  http.patch('*/api/v1/admin/sales-revenues/:id/custom-fields', async ({ params, request }) => {
    const row = findRow(params.id);
    if (!row) return revenueNotFound();
    const body = await readJson(request);
    if (!isRecord(body) || !isRecord(body.values)) {
      return badRequest('values', 'JSON 객체여야 합니다.');
    }
    const invalid = invalidValues(state.table.properties, body.values);
    if (invalid) return badRequest(invalid.field, invalid.reason);
    for (const [key, value] of Object.entries(body.values)) {
      if (value === null) delete row.customFields[key];
      else row.customFields[key] = value;
    }
    return HttpResponse.json(ok({ salesRevenueId: row.id, customFields: { ...row.customFields } }));
  }),

  http.patch('*/api/v1/admin/sales-revenues/:id', async ({ params, request }) => {
    const row = findRow(params.id);
    if (!row) return revenueNotFound();
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    if ('kind' in body) return badRequest('kind', '종류는 바꿀 수 없습니다.');
    if ('amount' in body && row.kind === 'AD_PRODUCT') {
      return badRequest('amount', '광고상품 결제의 금액은 계약의 결제 금액을 읽습니다.');
    }
    const fields = readFields(body);
    if (fields instanceof Response) return fields;
    if ('salesLeadId' in body) {
      if (typeof body.salesLeadId !== 'number')
        return badRequest('salesLeadId', '비울 수 없습니다.');
      if (!leadsById().has(body.salesLeadId)) return leadNotFound();
      fields.salesLeadId = body.salesLeadId;
    }
    if ('advertisementContractId' in body) {
      const contractId = body.advertisementContractId;
      if (row.kind !== 'AD_PRODUCT') {
        return badRequest('advertisementContractId', '기타 결제는 광고 계약을 붙이지 않습니다.');
      }
      if (typeof contractId !== 'number') {
        return badRequest('advertisementContractId', '광고상품 결제는 광고 계약이 있어야 합니다.');
      }
      if (!contractOf(contractId)) return contractNotFound();
      if (takenBy(contractId, row.id)) return contractTaken();
      fields.advertisementContractId = contractId;
    }
    const period = invalidPeriod({ ...row, ...fields });
    if (period) return period;
    Object.assign(row, fields);
    return respond(row);
  }),

  http.delete('*/api/v1/admin/sales-revenues/:id', ({ params }) => {
    const row = findRow(params.id);
    if (!row) return revenueNotFound();
    state.rows = state.rows.filter((item) => item !== row);
    return HttpResponse.json(ok(null));
  }),
];

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesRevenueStore(): void {
  state = { table: seedTable(), rows: seed() };
}
