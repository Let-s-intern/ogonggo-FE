import { http, HttpResponse, type HttpHandler } from 'msw';
import type { AdminSalesBoardTableResponse } from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES, USER_MEMBER_FIXTURES } from '../fixtures/admin-member';
import { advertisementStore } from '../fixtures/advertisement-exposures';
import { generalMemberName } from './members';
import { ok } from './paging';
import { salesBoardRows } from './salesLeads';
import { optionRef } from './salesOptions';
import {
  badRequest,
  customFieldsOf,
  invalidValues,
  isCalendarDate,
  isRecord,
  readTable,
  type Invalid,
} from './salesTable';

/**
 * 세일즈 매출 기록(백엔드 없음, 이 목이 계약 초안이다). 옛 세일즈 대시보드의 딜을 옮겨 오는 곳이기도 하다.
 *
 * 종류(`kind`)와 상태(`status`)는 운영자가 더하고 이름을 바꾸고 지우는 선택지다(`/options`). 행에는 선택지 id 가 저장된다.
 * - 상태 선택지마다 묶음(`group`)이 있다. `REVENUE` 는 매출로 세고 `PENDING` 은 진행 중 금액, `CLOSED` 는 어디에도 세지 않는다
 *   (집계는 화면이 한다). 시작 값은 옛 대시보드의 딜 상태 그대로이고 id 도 옛 값에서 왔다. `REVENUE` 상태는 하나 이상 있어야
 *   한다(광고상품 행의 상태다).
 * - 쓰는 행이 있는 선택지는 지울 수 없다(400 `SALES_REVENUE_OPTION_IN_USE`). 광고상품 행의 상태는 세지 않는다.
 *
 * 광고상품(`AD_PRODUCT`, 지우지 못하는 고정 종류)은 승인된 광고 계약이다(2026-12-09 사용자: 승인 계약은 리드·회원 연결과
 * 상관없이 매출이다). 서버는 계약이 승인될 때 만들고, 목은 매출 목록을 읽을 때 승인 계약마다 하나씩 맞춘다
 * (`syncApprovedContracts`). 사람이 만들거나 지우거나 종류를 바꾸지 않는다.
 * - 계약에서 읽는 칸(저장하지 않음): 금액은 `paymentAmount`(없으면 `null`), 상태는 묶음이 `REVENUE` 인 첫 상태, 기간은 계약
 *   상품 기간의 가장 이른 시작일~가장 늦은 종료일(상품에 시작일이 없으면 시작일은 계약 수정일), 회원(`member`)은 계약 회원,
 *   붙는 행(`salesLeadId`)은 그 회원을 연결 회원으로 둔 리드·고객사 행이다(여럿이면 id 가 작은 행, 없으면 `null`). 회사명으로
 *   추측해 붙이지 않는다.
 * - 이름·메모·사용자 속성은 저장값이고 고칠 수 있다. 처음 이름은 공고명이다.
 * - 계약이 승인이 아니게 되면 그 행은 목록에서 빠진다(저장은 남아 다시 승인되면 그대로 보인다).
 * - 기타 종류(`OTHER` 와 운영자가 더한 종류)는 리드·고객사 행(`salesLeadId`) 하나에 붙은 결제 한 건이고 금액을 직접 적는다.
 *   옛 딜 id 는 `legacyId` 에 둔다. 계약을 붙이지 않는다.
 *
 * 경로
 * - `GET /api/v1/admin/sales-revenues` → `{ revenues }` 전부. 지운 리드·고객사에 붙은 기타 기록과 승인이 아닌 계약의 광고상품
 *   기록은 빠진다. 거르기는 화면이 한다.
 * - `POST /api/v1/admin/sales-revenues` → 만든 행. `kind`·`salesLeadId`·`name` 필수. `AD_PRODUCT` 는 400 이다.
 * - `PATCH /api/v1/admin/sales-revenues/{id}` → 바꾼 행. 보낸 고정 칸만 바꾼다. 종류는 광고상품이 아닌 종류끼리만 바꾼다.
 *   광고상품 행에 `kind`·`amount`·`status`·`periodStartDate`·`periodEndDate`·`salesLeadId`·`advertisementContractId` 를
 *   보내면 400 이다.
 * - `PATCH /api/v1/admin/sales-revenues/{id}/custom-fields` `{ values }` → `{ salesRevenueId, customFields }`. 리드와 같은 합치기
 *   규칙이다(키는 매출 표 문서의 속성 id, `null` 은 지우기, 하나라도 틀리면 아무것도 바꾸지 않음).
 * - `POST /api/v1/admin/sales-revenues/deletions` `{ salesRevenueIds }` → `{ deletedCount, skippedCount }`. 500건까지. 없는 id 와
 *   광고상품 행은 건너뛴다.
 * - `DELETE /api/v1/admin/sales-revenues/{id}` → `null`. 광고상품 행은 400 이다.
 * - `GET·PUT /api/v1/admin/sales-revenues/table` → 매출 표 문서. 리드 표 문서(`./salesTable.ts`)와 모양·검사가 같다.
 * - `GET·PUT /api/v1/admin/sales-revenues/options` → `{ kinds, statuses }`. PUT 은 목록 전체를 받아 바꾼다. 순서가 곧 보이는
 *   순서다. id 는 화면이 만들고(1~40자), 이름은 앞뒤 공백을 지운 1~30자로 목록 안에서 겹치지 않는다.
 * - `POST /api/v1/admin/sales-revenues/imports` `{ rows }` → `{ createdCount, skippedCount, skippedLegacyIds }`. CSV 가져오기다.
 *   행마다 `salesLeadId`·`name`·`amount`·`status`·`periodStartDate`·`periodEndDate`·`memo`·`legacyId`·`customFields` 를 받고
 *   만들기와 같은 규칙으로 검사한다. 종류는 모두 기타(`OTHER`)다. 2,000행까지. 한 행이라도 틀리면 아무것도 만들지 않고 400 의
 *   message 에 어긴 칸을 모두 한 줄씩(`[rows[3].amount] ...`) 준다. 옛 딜 id 가 이미 있거나 앞 행과 겹치는 행은 건너뛴다.
 *
 * 검사 실패는 400 `BAD_REQUEST`(`[field] reason`), 없는 매출 기록·리드는 404 다.
 */

/** 광고상품 종류의 id. 지우지 못하는 고정 선택지다. */
export const AD_PRODUCT_KIND = 'AD_PRODUCT';

export type SalesRevenueStatusGroup = 'PENDING' | 'REVENUE' | 'CLOSED';

export interface SalesRevenueKindOption {
  id: string;
  name: string;
}

export interface SalesRevenueStatusOption {
  id: string;
  name: string;
  group: SalesRevenueStatusGroup;
}

export interface AdminSalesRevenueOptionsResponse {
  kinds: SalesRevenueKindOption[];
  statuses: SalesRevenueStatusOption[];
}

/** 목록 한 줄(계약 초안). 없는 값은 `null` 이다. */
export interface AdminSalesRevenueResponse {
  id: number;
  kind: string;
  /** 광고상품은 계약 회원을 연결 회원으로 둔 행이고, 없으면 `null` 이다. */
  salesLeadId: number | null;
  /**
   * 붙은 리드·고객사 행의 요약. 매출 표의 리드 칸(기본으로 숨김)이 읽는다. 단계·카테고리는 세일즈 옵션 이름, 담당자는 이름,
   * `customFields` 는 세일즈 보드 목록 표의 사용자 정의 값이다. 붙은 행이 없으면 `null`.
   */
  salesLead: {
    id: number;
    kind: 'LEAD' | 'CUSTOMER';
    companyName: string;
    name: string | null;
    title: string | null;
    email: string | null;
    stage: { id: number; name: string } | null;
    category: { id: number; name: string } | null;
    manager: { userId: number; name: string | null } | null;
    customFields: Record<string, unknown>;
  } | null;
  advertisementContractId: number | null;
  advertisementContract: {
    id: number;
    companyName: string;
    recruitmentTitle: string;
    status: string;
    paymentAmount: number | null;
  } | null;
  /**
   * 광고상품 행의 계약 회원. `displayName` 은 기관명, 없으면 이름, 없으면 이메일이다. 계약에 회원이 없거나 기타 행이면 `null`
   * (화면은 광고상품 행이면 `비회원` 으로 적는다).
   */
  member: { userId: number; displayName: string } | null;
  name: string;
  /** `OTHER` 는 적은 값, `AD_PRODUCT` 는 계약의 결제 금액(없으면 `null`). */
  amount: number | null;
  status: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: Record<string, unknown>;
  createdAt: string;
}

interface Stored {
  id: number;
  kind: string;
  /** 기타만 쓴다. 광고상품은 응답할 때 계약 회원으로 찾는다. */
  salesLeadId: number | null;
  advertisementContractId: number | null;
  name: string;
  /** 기타만 쓴다. 광고상품의 금액·상태·기간은 응답할 때 계약에서 읽는다. */
  amount: number | null;
  status: string;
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
const MAX_PER_IMPORT = 2000;
/** 가져온 기록의 종류. 옛 딜은 모두 기타 결제다. */
const IMPORT_KIND = 'OTHER';
const OPTION_ID_MAX = 40;
const OPTION_NAME_MAX = 30;
const STATUS_GROUPS: readonly string[] = ['PENDING', 'REVENUE', 'CLOSED'];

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

/** 시작 선택지. 상태는 옛 대시보드 `DEAL_STATUS` 의 순서와 매출 규칙(`REVENUE_STATUS`) 그대로다. */
function seedOptions(): AdminSalesRevenueOptionsResponse {
  return {
    kinds: [
      { id: AD_PRODUCT_KIND, name: '광고상품' },
      { id: 'OTHER', name: '기타' },
    ],
    statuses: [
      { id: 'NOT_STARTED', name: '시작 전', group: 'PENDING' },
      { id: 'DISCUSSING', name: '논의 진행 중', group: 'PENDING' },
      { id: 'IN_PROGRESS', name: '사업 진행 중', group: 'REVENUE' },
      { id: 'AD_DONE', name: '광고 완료', group: 'REVENUE' },
      { id: 'REPORT_DONE', name: '보고 완료', group: 'REVENUE' },
      { id: 'DONE', name: '완료', group: 'REVENUE' },
      { id: 'DROP', name: 'Drop', group: 'CLOSED' },
      { id: 'FAIL', name: 'Fail', group: 'CLOSED' },
    ],
  };
}

type SeedRow = [
  salesLeadId: number,
  name: string,
  amount: number | null,
  status: string,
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

/**
 * 운영자가 이름·사용자 속성을 고쳐 둔 광고상품 행. 광고 계약 목(`../fixtures/advertisement-contracts.ts`)의 승인 계약 id 를
 * 가리킨다. 나머지 칸은 계약에서 읽는다.
 */
const AD_PRODUCT_SEED: [contractId: number, name: string, paid: boolean][] = [
  [1, '공고 상세 배너 11월', true],
  [4, '비즈니스 공고 등록', true],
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
  for (const [contractId, name, paid] of AD_PRODUCT_SEED) {
    rows.push({
      ...adProductRow(rows.length + 1, contractId, name),
      customFields: { [TYPE]: 'o_ad_job', [SEGMENT]: 'o_b2b', [PAID]: paid },
      createdAt: createdAt(rows.length),
    });
  }
  return rows;
}

/** 승인 계약 하나의 광고상품 행. 저장하는 칸만 채운다(금액·상태·기간·붙는 행은 응답할 때 계약에서 읽는다). */
function adProductRow(id: number, contractId: number, name: string): Stored {
  return {
    id,
    kind: AD_PRODUCT_KIND,
    salesLeadId: null,
    advertisementContractId: contractId,
    name,
    amount: null,
    status: '',
    periodStartDate: null,
    periodEndDate: null,
    memo: null,
    legacyId: null,
    customFields: {},
    createdAt: kstNow(),
  };
}

const initialState = () => ({ table: seedTable(), options: seedOptions(), rows: seed() });

let state = initialState();

const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const revenueNotFound = () =>
  error(404, 'SALES_REVENUE_NOT_FOUND', '매출 기록을 찾을 수 없습니다.');
const leadNotFound = () => error(404, 'SALES_LEAD_NOT_FOUND', '리드·고객사를 찾을 수 없습니다.');
const optionInUse = (name: string, count: number) =>
  error(
    400,
    'SALES_REVENUE_OPTION_IN_USE',
    `'${name}'을(를) 쓰는 매출 기록이 ${count}건 있어 지울 수 없습니다. 그 기록의 값을 먼저 바꿔 주세요.`,
  );

const hasKind = (id: unknown) => state.options.kinds.some((option) => option.id === id);

const contractOf = (id: number | null) =>
  id === null ? undefined : advertisementStore.contracts.find((contract) => contract.id === id);
const leadsById = () => new Map(salesBoardRows().map((row) => [row.id, row]));
const ref = (option: { id: number; name: string } | undefined) =>
  option ? { id: option.id, name: option.name } : null;

const isAdProduct = (row: Stored) => row.kind === AD_PRODUCT_KIND;

/** 광고상품 행의 상태. 묶음이 `REVENUE` 인 첫 상태다(옵션 저장이 하나는 남게 막는다). */
const adProductStatus = () =>
  (state.options.statuses.find((option) => option.group === 'REVENUE') ?? state.options.statuses[0])
    ?.id ?? '';

/** 계약 회원의 표시 이름. 기관명, 없으면 이름, 없으면 이메일. 모르는 회원이면 `회원 {id}`. */
function memberOf(userId: number | undefined): AdminSalesRevenueResponse['member'] {
  if (userId === undefined) return null;
  const company = COMPANY_MEMBER_FIXTURES.find((member) => member.id === userId);
  const user = USER_MEMBER_FIXTURES.find((member) => member.id === userId);
  const displayName = company
    ? company.companyName || company.managerName || company.managerEmail
    : user
      ? generalMemberName(user.id) || user.email
      : undefined;
  return { userId, displayName: displayName || `회원 ${userId}` };
}

/** 계약 회원을 연결 회원으로 둔 행. 여럿이면 id 가 작은 행이다. */
const leadOfMember = (userId: number | undefined, rows: ReturnType<typeof salesBoardRows>) =>
  userId === undefined
    ? undefined
    : rows.filter((row) => row.linkedUserId === userId).sort((a, b) => a.id - b.id)[0];

/** 승인 계약 중 광고상품 행이 없는 것에 행을 만든다. 이름은 공고명이다. */
function syncApprovedContracts(): void {
  for (const contract of advertisementStore.contracts) {
    if (contract.status !== 'APPROVED') continue;
    if (state.rows.some((row) => row.advertisementContractId === contract.id)) continue;
    const id = Math.max(0, ...state.rows.map((row) => row.id)) + 1;
    state.rows.push(adProductRow(id, contract.id, contract.recruitmentTitle));
  }
}

function toResponse(
  row: Stored,
  leads: ReturnType<typeof leadsById>,
): AdminSalesRevenueResponse | null {
  const contract = contractOf(row.advertisementContractId);
  if (isAdProduct(row)) {
    // 승인이 아닌 계약의 행은 빠진다.
    if (contract?.status !== 'APPROVED') return null;
    const starts = contract.products.flatMap((product) => product.startDate ?? []).sort();
    const ends = contract.products.flatMap((product) => product.endDate ?? []).sort();
    const lead = leadOfMember(contract.userId, [...leads.values()]);
    return responseOf(row, lead, contract, {
      salesLeadId: lead?.id ?? null,
      amount: contract.paymentAmount ?? null,
      status: adProductStatus(),
      periodStartDate: starts[0] ?? contract.updatedAt.slice(0, 10),
      periodEndDate: ends.at(-1) ?? null,
      member: memberOf(contract.userId),
    });
  }
  const lead = row.salesLeadId === null ? undefined : leads.get(row.salesLeadId);
  // 지운 리드·고객사에 붙은 기록은 빠진다.
  if (!lead) return null;
  return responseOf(row, lead, contract, {
    salesLeadId: row.salesLeadId,
    amount: row.amount,
    status: row.status,
    periodStartDate: row.periodStartDate,
    periodEndDate: row.periodEndDate,
    member: null,
  });
}

type Derived = Pick<
  AdminSalesRevenueResponse,
  'salesLeadId' | 'amount' | 'status' | 'periodStartDate' | 'periodEndDate' | 'member'
>;

function responseOf(
  row: Stored,
  lead: ReturnType<typeof salesBoardRows>[number] | undefined,
  contract: ReturnType<typeof contractOf>,
  derived: Derived,
): AdminSalesRevenueResponse {
  return {
    id: row.id,
    kind: row.kind,
    salesLeadId: derived.salesLeadId,
    salesLead: lead
      ? {
          id: lead.id,
          kind: lead.kind,
          companyName: lead.companyName,
          name: lead.name ?? null,
          title: lead.title ?? null,
          email: lead.email ?? null,
          stage: ref(optionRef(lead.stageOptionId)),
          category: ref(optionRef(lead.categoryOptionId)),
          manager: lead.manager
            ? { userId: lead.manager.userId, name: lead.manager.name ?? null }
            : null,
          customFields: { ...customFieldsOf(lead.id) },
        }
      : null,
    advertisementContractId: row.advertisementContractId,
    advertisementContract: contract
      ? {
          id: contract.id,
          companyName: contract.companyName,
          recruitmentTitle: contract.recruitmentTitle,
          status: contract.status,
          paymentAmount: contract.paymentAmount ?? null,
        }
      : null,
    member: derived.member,
    name: row.name,
    amount: derived.amount,
    status: derived.status,
    periodStartDate: derived.periodStartDate,
    periodEndDate: derived.periodEndDate,
    memo: row.memo,
    legacyId: row.legacyId,
    customFields: { ...row.customFields },
    createdAt: row.createdAt,
  };
}

const respond = (row: Stored) => HttpResponse.json(ok(toResponse(row, leadsById())));

/** 광고상품 행이 계약에서 읽는 칸. PATCH 로 보내면 400 이다. */
const AD_PRODUCT_DERIVED = [
  'kind',
  'amount',
  'status',
  'periodStartDate',
  'periodEndDate',
  'salesLeadId',
  'advertisementContractId',
] as const;
const adProductOnly = () =>
  badRequest('kind', '광고상품은 승인된 광고 계약으로만 생깁니다. 기타 종류만 만들고 지웁니다.');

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

function readStatus(raw: unknown): Read<string> {
  if (typeof raw !== 'string' || !state.options.statuses.some((option) => option.id === raw)) {
    return { field: 'status', reason: `${String(raw)}는 고를 수 없는 값입니다.` };
  }
  return { value: raw };
}

/** 선택지 목록 하나의 검사. 상태 목록이면 묶음도 본다. */
function readOptionList<T extends SalesRevenueKindOption>(
  field: string,
  raw: unknown,
  withGroup: boolean,
): Read<T[]> {
  if (!Array.isArray(raw) || raw.length === 0) return { field, reason: '비울 수 없습니다.' };
  const ids = new Set<string>();
  const names = new Set<string>();
  const options: T[] = [];
  for (const [index, item] of raw.entries()) {
    const at = `${field}[${index}]`;
    if (!isRecord(item)) return { field: at, reason: 'JSON 객체여야 합니다.' };
    const { id, name, group } = item;
    if (typeof id !== 'string' || !id || id.length > OPTION_ID_MAX) {
      return { field: `${at}.id`, reason: `1~${OPTION_ID_MAX}자 글자여야 합니다.` };
    }
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed || trimmed.length > OPTION_NAME_MAX) {
      return { field: `${at}.name`, reason: `1~${OPTION_NAME_MAX}자여야 합니다.` };
    }
    if (ids.has(id)) return { field: `${at}.id`, reason: '겹치는 id 입니다.' };
    if (names.has(trimmed)) return { field: `${at}.name`, reason: '같은 이름이 이미 있습니다.' };
    if (withGroup && (typeof group !== 'string' || !STATUS_GROUPS.includes(group))) {
      return { field: `${at}.group`, reason: `${String(group)}는 고를 수 없는 값입니다.` };
    }
    ids.add(id);
    names.add(trimmed);
    options.push((withGroup ? { id, name: trimmed, group } : { id, name: trimmed }) as T);
  }
  return { value: options };
}

/** 빠진 선택지 중 쓰는 행이 있는 첫 선택지의 응답. 없으면 `undefined`. */
function removedInUse(
  before: SalesRevenueKindOption[],
  after: SalesRevenueKindOption[],
  used: (row: Stored) => string,
): Response | undefined {
  for (const option of before) {
    if (after.some((item) => item.id === option.id)) continue;
    const count = state.rows.filter((row) => used(row) === option.id).length;
    if (count > 0) return optionInUse(option.name, count);
  }
  return undefined;
}

/** 고정 칸 검사. 보낸 칸만 본다. 바꿀 칸들과 어긴 칸 모두를 검사 순서대로 준다. */
function checkFields(body: Record<string, unknown>): {
  fields: Partial<Stored>;
  invalid: Invalid[];
} {
  const fields: Partial<Stored> = {};
  const invalid: Invalid[] = [];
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
    if ('field' in read) invalid.push(read);
    else Object.assign(fields, { [key]: read.value });
  }
  return { fields, invalid };
}

/** 고정 칸 검사. 처음 어긴 칸의 응답, 또는 바꿀 칸들을 준다. */
function readFields(body: Record<string, unknown>): Response | Partial<Stored> {
  const { fields, invalid } = checkFields(body);
  const first = invalid[0];
  return first ? badRequest(first.field, first.reason) : fields;
}

/** 기간 끝이 시작보다 앞이면 400. */
function invalidPeriod(row: Pick<Stored, 'periodStartDate' | 'periodEndDate'>) {
  return row.periodStartDate && row.periodEndDate && row.periodEndDate < row.periodStartDate
    ? badRequest('periodEndDate', '기간 종료일은 시작일보다 앞일 수 없습니다.')
    : undefined;
}

/**
 * 가져오기 한 행의 검사. 맞으면 만들 행(id·만든 때 빼고), 틀리면 어긴 칸 모두(`rows[i].` 를 붙인 이름). 이름은 보내지 않아도
 * 비운 것으로 본다.
 */
function readImportRow(
  raw: unknown,
  index: number,
  leads: ReturnType<typeof leadsById>,
): Omit<Stored, 'id' | 'createdAt'> | Invalid[] {
  const at = `rows[${index}]`;
  if (!isRecord(raw)) return [{ field: at, reason: 'JSON 객체여야 합니다.' }];
  const { fields, invalid } = checkFields({ name: null, ...raw });
  const problems = invalid.map((item) => ({ field: `${at}.${item.field}`, reason: item.reason }));
  const { salesLeadId } = raw;
  if (typeof salesLeadId !== 'number') {
    problems.push({ field: `${at}.salesLeadId`, reason: '비울 수 없습니다.' });
  } else if (!leads.has(salesLeadId)) {
    problems.push({ field: `${at}.salesLeadId`, reason: '없는 리드·고객사입니다.' });
  }
  const customFields = raw.customFields ?? {};
  if (!isRecord(customFields)) {
    problems.push({ field: `${at}.customFields`, reason: 'JSON 객체여야 합니다.' });
  } else {
    const wrong = invalidValues(state.table.properties, customFields);
    if (wrong) {
      problems.push({
        field: `${at}.customFields.${wrong.field.slice('values.'.length)}`,
        reason: wrong.reason,
      });
    }
  }
  const row = {
    kind: IMPORT_KIND,
    salesLeadId: salesLeadId as number,
    advertisementContractId: null,
    name: fields.name ?? '',
    amount: fields.amount ?? null,
    status: fields.status ?? state.options.statuses[0]?.id ?? '',
    periodStartDate: fields.periodStartDate ?? null,
    periodEndDate: fields.periodEndDate ?? null,
    memo: fields.memo ?? null,
    legacyId: fields.legacyId ?? null,
    customFields: Object.fromEntries(
      Object.entries(isRecord(customFields) ? customFields : {}).filter(
        ([, value]) => value !== null,
      ),
    ),
  };
  if (row.periodStartDate && row.periodEndDate && row.periodEndDate < row.periodStartDate) {
    problems.push({
      field: `${at}.periodEndDate`,
      reason: '기간 종료일은 시작일보다 앞일 수 없습니다.',
    });
  }
  return problems.length > 0 ? problems : row;
}

const readJson = async (request: Request): Promise<unknown> => request.json().catch(() => null);

export const salesRevenueHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-revenues/table', () => HttpResponse.json(ok(state.table))),

  http.put('*/api/v1/admin/sales-revenues/table', async ({ request }) => {
    const table = readTable(await readJson(request));
    if ('field' in table) return badRequest(table.field, table.reason);
    state.table = table;
    return HttpResponse.json(ok(state.table));
  }),

  http.get('*/api/v1/admin/sales-revenues/options', () => HttpResponse.json(ok(state.options))),

  http.put('*/api/v1/admin/sales-revenues/options', async ({ request }) => {
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const kinds = readOptionList<SalesRevenueKindOption>('kinds', body.kinds, false);
    if ('field' in kinds) return badRequest(kinds.field, kinds.reason);
    const statuses = readOptionList<SalesRevenueStatusOption>('statuses', body.statuses, true);
    if ('field' in statuses) return badRequest(statuses.field, statuses.reason);
    if (!kinds.value.some((option) => option.id === AD_PRODUCT_KIND)) {
      return badRequest('kinds', '광고상품 종류는 지울 수 없습니다.');
    }
    if (!statuses.value.some((option) => option.group === 'REVENUE')) {
      return badRequest('statuses', '매출로 세는 상태가 하나는 있어야 합니다(광고상품의 상태).');
    }
    // 광고상품 행의 상태는 계약에서 읽어 저장하지 않으므로 세지 않는다.
    const inUse =
      removedInUse(state.options.kinds, kinds.value, (row) => row.kind) ??
      removedInUse(state.options.statuses, statuses.value, (row) =>
        isAdProduct(row) ? '' : row.status,
      );
    if (inUse) return inUse;
    state.options = { kinds: kinds.value, statuses: statuses.value };
    return HttpResponse.json(ok(state.options));
  }),

  http.post('*/api/v1/admin/sales-revenues/imports', async ({ request }) => {
    const body = await readJson(request);
    const rows = isRecord(body) ? body.rows : undefined;
    if (!Array.isArray(rows) || rows.length === 0) return badRequest('rows', '비울 수 없습니다.');
    if (rows.length > MAX_PER_IMPORT) {
      return badRequest('rows', `한 번에 ${MAX_PER_IMPORT}행까지입니다.`);
    }
    if (!hasKind(IMPORT_KIND)) {
      return badRequest('kind', '기타 종류가 없어 가져올 수 없습니다.');
    }
    const leads = leadsById();
    const read = rows.map((raw, index) => readImportRow(raw, index, leads));
    const problems = read.flatMap((item) => (Array.isArray(item) ? item : []));
    if (problems.length > 0) {
      return HttpResponse.json(
        {
          status: 400,
          code: 'BAD_REQUEST',
          message: problems.map(({ field, reason }) => `[${field}] ${reason}`).join('\n'),
        },
        { status: 400 },
      );
    }
    const legacyIds = new Set(state.rows.flatMap((row) => row.legacyId ?? []));
    const skippedLegacyIds: string[] = [];
    let createdCount = 0;
    const createdAt = kstNow();
    for (const row of read as Omit<Stored, 'id' | 'createdAt'>[]) {
      if (row.legacyId && legacyIds.has(row.legacyId)) {
        skippedLegacyIds.push(row.legacyId);
        continue;
      }
      if (row.legacyId) legacyIds.add(row.legacyId);
      state.rows.push({
        ...row,
        id: Math.max(0, ...state.rows.map((item) => item.id)) + 1,
        createdAt,
      });
      createdCount += 1;
    }
    return HttpResponse.json(
      ok({ createdCount, skippedCount: skippedLegacyIds.length, skippedLegacyIds }),
    );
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
      const row = findRow(id);
      // 광고상품 행은 계약에서 생기므로 지우지 않고 건너뛴다.
      if (row && !isAdProduct(row)) {
        state.rows = state.rows.filter((item) => item !== row);
        deletedCount += 1;
      } else skippedCount += 1;
    }
    return HttpResponse.json(ok({ deletedCount, skippedCount }));
  }),

  http.get('*/api/v1/admin/sales-revenues', () => {
    syncApprovedContracts();
    const leads = leadsById();
    const revenues = state.rows.flatMap((row) => toResponse(row, leads) ?? []);
    return HttpResponse.json(ok({ revenues }));
  }),

  http.post('*/api/v1/admin/sales-revenues', async ({ request }) => {
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const { kind, salesLeadId, advertisementContractId } = body;
    if (typeof kind !== 'string' || !hasKind(kind)) {
      return badRequest('kind', `${String(kind)}는 고를 수 없는 값입니다.`);
    }
    if (kind === AD_PRODUCT_KIND) return adProductOnly();
    if (!('name' in body)) return badRequest('name', '비울 수 없습니다.');
    if (typeof salesLeadId !== 'number') return badRequest('salesLeadId', '비울 수 없습니다.');
    if (!leadsById().has(salesLeadId)) return leadNotFound();
    const fields = readFields(body);
    if (fields instanceof Response) return fields;
    if (advertisementContractId != null) {
      return badRequest(
        'advertisementContractId',
        '광고상품이 아니면 광고 계약을 붙이지 않습니다.',
      );
    }
    const customFields = isRecord(body.customFields) ? body.customFields : {};
    const invalid = invalidValues(state.table.properties, customFields);
    if (invalid)
      return badRequest(`customFields.${invalid.field.slice('values.'.length)}`, invalid.reason);
    const row: Stored = {
      id: Math.max(0, ...state.rows.map((item) => item.id)) + 1,
      kind,
      salesLeadId,
      advertisementContractId: null,
      name: fields.name ?? '',
      amount: fields.amount ?? null,
      status: fields.status ?? state.options.statuses[0]?.id ?? '',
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
    if (isAdProduct(row)) {
      const derived = AD_PRODUCT_DERIVED.find((key) => key in body);
      if (derived) {
        return badRequest(derived, '광고상품의 이 칸은 광고 계약에서 읽어 고칠 수 없습니다.');
      }
    } else if ('kind' in body) {
      if (body.kind === AD_PRODUCT_KIND) return adProductOnly();
      if (!hasKind(body.kind)) {
        return badRequest('kind', `${String(body.kind)}는 고를 수 없는 값입니다.`);
      }
    }
    if ('advertisementContractId' in body) {
      return badRequest(
        'advertisementContractId',
        '광고상품이 아니면 광고 계약을 붙이지 않습니다.',
      );
    }
    const fields = readFields(body);
    if (fields instanceof Response) return fields;
    if ('kind' in body) fields.kind = body.kind as string;
    if ('salesLeadId' in body) {
      if (typeof body.salesLeadId !== 'number')
        return badRequest('salesLeadId', '비울 수 없습니다.');
      if (!leadsById().has(body.salesLeadId)) return leadNotFound();
      fields.salesLeadId = body.salesLeadId;
    }
    const period = invalidPeriod({ ...row, ...fields });
    if (period) return period;
    Object.assign(row, fields);
    return respond(row);
  }),

  http.delete('*/api/v1/admin/sales-revenues/:id', ({ params }) => {
    const row = findRow(params.id);
    if (!row) return revenueNotFound();
    if (isAdProduct(row)) return adProductOnly();
    state.rows = state.rows.filter((item) => item !== row);
    return HttpResponse.json(ok(null));
  }),
];

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesRevenueStore(): void {
  state = initialState();
}
