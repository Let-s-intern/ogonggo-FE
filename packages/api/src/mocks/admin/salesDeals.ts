import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesBoardTableResponse,
  AdminSalesDealContractResponse,
  AdminSalesDealOptionsResponse,
  AdminSalesDealResponse,
  AdminSalesDealStageResponse,
} from '../../generated/admin/models';
import { advertisementStore } from '../fixtures/advertisement-exposures';
import { ok, serverNull } from './paging';
import { linkedUserIdOf, managerOf, salesBoardRows } from './salesLeads';
import { appendDealChange, registerDealLookup } from './salesTimeline';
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
 * 세일즈 딜(PRD `prd-sales-deal.md`, 백엔드 LC-3721). 이 목이 BE 의 계약 초안이었고, 백엔드와 달라진 점
 * (`.claude/tasks/memos/sales-deal-backend-decisions.md` 의 `목 → 백엔드` 표)을 반영해 백엔드처럼 답한다. 리드·고객사 행(`salesLeadId`) 하나에 딜이
 * 여럿 붙고, 딜 하나에 결제(`payment`) 하나가 있다. 옛 세일즈 대시보드의 딜을 옮겨 오는 곳이기도 하다(옛 딜 id 는 `legacyId`).
 *
 * 딜 하나는 광고 계약 하나를 가리킬 수 있다(LC-3730). 응답의 `advertisementContract` 는 그 계약의 요약(id, 회사명, 공고명,
 * 상태)이고 계약은 광고 목 저장소(`../fixtures/advertisement-exposures.ts`)에서 읽는다. 계약 하나는 지우지 않은 딜 하나에만
 * 붙는다. 지운 딜의 연결은 풀린 것으로 보아 그 계약을 다른 딜에 다시 붙일 수 있다. 매출은 여전히 딜의 결제만 센다.
 *
 * 단계(`stageId`)는 운영자가 더하고 이름을 바꾸고 지우는 선택지다(`/options`). 선택지마다 `excludeFromUnpaid`(미결제 금액에서
 * 뺌)가 있다. 시작 값은 옛 대시보드의 딜 단계 8개이고 Drop·Fail 만 뺀다. 매출·미결제 집계는 화면이 한다. 쓰는 딜이 있는 단계는
 * 지울 수 없다(400 `SALES_DEAL_STAGE_IN_USE`).
 *
 * 경로(모두 `/api/v1/admin/sales-deals` 아래)
 * - `GET` → `{ deals }` 전부. 지운 리드·고객사에 붙은 딜은 빠진다. 거르기는 화면이 한다.
 * - `POST` → 만든 딜(201). `salesLeadId`(없거나 숫자가 아니면 400, 없는 행이면 404)·`name` 필수. 선택: `stageId`(없으면 첫 단계),
 *   `periodStartDate`·`periodEndDate`, `managerUserId`(관리자 회원), `memo`, `legacyId`, `payment`
 *   `{ amount, paid, paidDate }`, `customFields`.
 * - `PATCH /{id}` → 바꾼 딜. 보낸 칸만 바꾸고 `null` 은 비운다(이름·리드·단계는 비울 수 없음). `payment` 는 보낸 칸만 합친다.
 *   지운 리드·고객사에 붙은 딜은 404 `SALES_LEAD_NOT_FOUND` 다(살아 있는 다른 리드로 옮기는 고치기는 된다). 사용자 속성도 같다.
 * - `DELETE /{id}` → `null`. 소프트 삭제라 이미 지운 딜도 200 이고, 처음부터 없던 id 만 404 다.
 * - `POST /deletions` `{ salesDealIds }` → `{ deletedCount, skippedCount }`. 500건까지. 식별자는 양수여야 한다.
 * - `PATCH /{id}/custom-fields` `{ values }` → `{ salesDealId, customFields }`. 리드와 같은 합치기 규칙이다(키는 딜 표 문서의
 *   속성 id, `null` 은 지우기, 하나라도 틀리면 아무것도 바꾸지 않음).
 * - `GET·PUT /options` → `{ stages }`. PUT 은 목록 전체를 받아 바꾼다. 순서가 곧 보이는 순서다. id 는 화면이 만들고(1~40자),
 *   이름은 앞뒤 공백을 지운 1~30자로 겹치지 않는다. 비울 수 없고 50개까지다. 쓰는 딜이 있는 단계를 빼면 400
 *   `SALES_DEAL_STAGE_IN_USE` 이고 문구는 어느 단계인지 적지 않는다(화면이 딜 목록으로 센다).
 * - `GET·PUT /table` → 딜 표 문서. 리드 표 문서(`./salesTable.ts`)와 모양·검사가 같다.
 * - `PUT /{id}/advertisement-contract` `{ advertisementContractId }` → 연결한 딜. 같은 계약이면 그대로 성공한다. 없는 계약은
 *   404 `ADVERTISEMENT_CONTRACT_NOT_FOUND`, 지우지 않은 다른 딜에 붙은 계약은 409 `ADVERTISEMENT_CONTRACT_LINKED_TO_OTHER_DEAL`,
 *   다른 계약이 붙은 딜은 409 `SALES_DEAL_ADVERTISEMENT_CONTRACT_ALREADY_LINKED`(해제한 뒤 연결한다).
 * - `DELETE /{id}/advertisement-contract` → `null`. 연결이 없어도 메모 없이 성공한다. 둘 다 지운 리드에 붙은 딜은 404
 *   `SALES_LEAD_NOT_FOUND` 다.
 * - `POST /imports` `{ rows }` → `{ createdCount, skippedCount, skippedLegacyIds }`. CSV 가져오기다. 행은 `POST` 본문과 같고
 *   2,000행까지. 한 행이라도 틀리면 아무것도 만들지 않고 400 이다. 필수·길이·형식 문제(서버의 Bean Validation)가 있으면 그것만
 *   칸 이름 순으로 `, ` 로 이어 주고, 없으면 나머지(단계·담당자·기간·리드·사용자 속성) 문제를 행 순서대로 한 줄씩
 *   (`[rows[3].stageId] ...`) 준다. 옛 딜 id 가 이미 있거나 앞 행과 겹치는 행은 건너뛴다.
 *
 * 검사 실패는 400 `BAD_REQUEST`(`[field] reason`), 없는 딜·리드는 404 다. 화면은 문구가 아니라 `[칸]` 과 `code` 로 맞춘다.
 *
 * 딜 변경 기록: 만들기·고치기(고정 칸, 사용자 속성)·지우기(한 건, 여러 건)는 그 딜의 리드 타임라인에 오늘 날짜의 딜 변경
 * (`DEAL_CHANGE`) 메모를 하나 남긴다(`./salesTimeline.ts`, 그 딜의 `salesDealId`·`salesDealName` 을 단다). 내용은 딜 이름과 바뀐 칸을 한 줄씩(`단계: 시작 전 → 완료`)이고,
 * 바뀐 것이 없는 저장은 남기지 않는다. 리드를 바꾸면 옛 리드와 새 리드 둘 다에 남긴다. CSV 가져오기는 옛 데이터 이전이라
 * 남기지 않는다.
 */

type SalesDealStageOption = AdminSalesDealStageResponse;

/** 저장소의 결제. 없는 값은 `null` 이다. */
interface SalesDealPayment {
  /** 원. 0 이상의 정수, 없으면 `null`. */
  amount: number | null;
  /** 결제 완료. 체크된 딜의 금액이 매출이다. */
  paid: boolean;
  paidDate: string | null;
}

/** 저장소의 딜. 지우면 `deleted` 만 켠다(소프트 삭제). */
interface Stored {
  id: number;
  salesLeadId: number;
  name: string;
  stageId: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  managerUserId: number | null;
  memo: string | null;
  legacyId: string | null;
  payment: SalesDealPayment;
  customFields: Record<string, unknown>;
  /** 연결한 광고 계약(`advertisement_contracts.id`). 없으면 `null`. */
  advertisementContractId: number | null;
  createdAt: string;
  deleted: boolean;
}

/** 고정 칸(결제 빼고). 만들기·고치기·가져오기가 같은 검사를 쓴다. */
type Fields = Pick<
  Stored,
  'name' | 'stageId' | 'periodStartDate' | 'periodEndDate' | 'managerUserId' | 'memo' | 'legacyId'
>;

const NAME_MAX = 200;
const MEMO_MAX = 2000;
const LEGACY_ID_MAX = 100;
const MAX_PER_DELETE = 500;
const MAX_PER_IMPORT = 2000;
const OPTION_ID_MAX = 40;
const OPTION_NAME_MAX = 30;
const MAX_STAGES = 50;

/** 만든 때. 서버의 `LocalDateTime` 처럼 초 아래 자리가 붙는다. */
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 23);

const TYPE = 'c_type';
const SEGMENT = 'c_segment';
const INVOICE = 'c_invoice';

/** 옛 대시보드의 유형·구분·계산서 상태를 사용자 속성으로 심는다. 결제 완료는 고정 칸이라 속성이 아니다. */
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

/** 시작 단계. 옛 대시보드 `DEAL_STATUS` 의 순서와 이름이고, id 도 옛 값에서 왔다. Drop·Fail 만 미결제에서 뺀다. */
function seedOptions(): AdminSalesDealOptionsResponse {
  return {
    stages: [
      { id: 'NOT_STARTED', name: '시작 전', excludeFromUnpaid: false },
      { id: 'DISCUSSING', name: '논의 진행 중', excludeFromUnpaid: false },
      { id: 'IN_PROGRESS', name: '사업 진행 중', excludeFromUnpaid: false },
      { id: 'AD_DONE', name: '광고 완료', excludeFromUnpaid: false },
      { id: 'REPORT_DONE', name: '보고 완료', excludeFromUnpaid: false },
      { id: 'DONE', name: '완료', excludeFromUnpaid: false },
      { id: 'DROP', name: 'Drop', excludeFromUnpaid: true },
      { id: 'FAIL', name: 'Fail', excludeFromUnpaid: true },
    ],
  };
}

type SeedRow = [
  salesLeadId: number,
  name: string,
  amount: number | null,
  stageId: string,
  period: [string, string] | null,
  type: string,
  segment: string,
  /** 결제 완료면 결제일(빈 글자는 결제일 없음), 아니면 `null`. */
  paidDate: string | null,
  invoice: string | null,
];

/** 회사·이름은 리드 목 행을 가리켜 그 행의 것을 쓴다. 결제일이 없는 결제 완료 딜은 매출 월이 기간 시작일이다. */
const SEED: SeedRow[] = [
  [
    3,
    '취업 특강 6월',
    1_200_000,
    'DONE',
    ['2026-06-10', '2026-06-10'],
    'o_edu',
    'o_b2u',
    '2026-06-12',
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
    '2026-08-05',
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
    '',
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
    null,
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
    '2026-09-03',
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
    null,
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
    '2026-08-20',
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
    null,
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
    null,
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
    '',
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
    null,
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
    '2026-07-20',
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
    '2026-10-28',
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
    null,
    null,
  ],
  [13, '연말 채용 박람회 홍보', 2_000_000, 'DISCUSSING', null, 'o_ad', 'o_b2b', null, null],
  [
    1,
    '인재 추천 수수료',
    3_500_000,
    'IN_PROGRESS',
    ['2026-11-01', '2026-12-31'],
    'o_hire',
    'o_b2b',
    null,
    'o_planned',
  ],
  [
    1,
    '공고 상세 배너 11월',
    400_000,
    'AD_DONE',
    ['2026-11-05', '2026-11-18'],
    'o_ad_job',
    'o_b2b',
    '2026-11-04',
    'o_card',
  ],
];

/** 시드 담당자. 리드 목의 담당자와 같은 관리자 회원이다. */
const SEED_MANAGER_ID = 1;

/** 시드 딜(1부터) 중 광고 계약을 연결해 둔 것. 계약은 광고 목 시드(`../fixtures/advertisement-contracts.ts`)의 어드민 등록 계약이다. */
const SEED_CONTRACT_LINKS: Record<number, number> = { 3: 6 };

function seed(): Stored[] {
  return SEED.map(
    ([salesLeadId, name, amount, stageId, period, type, segment, paidDate, invoice], index) => ({
      id: index + 1,
      salesLeadId,
      name,
      stageId,
      periodStartDate: period?.[0] ?? null,
      periodEndDate: period?.[1] ?? null,
      managerUserId: index % 3 === 2 ? null : SEED_MANAGER_ID,
      memo: null,
      legacyId: `deal-${String(index + 1).padStart(3, '0')}`,
      payment: { amount, paid: paidDate !== null, paidDate: paidDate || null },
      customFields: {
        [TYPE]: type,
        [SEGMENT]: segment,
        ...(invoice ? { [INVOICE]: invoice } : {}),
      },
      advertisementContractId: SEED_CONTRACT_LINKS[index + 1] ?? null,
      createdAt: `2026-${String(6 + (index % 6)).padStart(2, '0')}-0${1 + (index % 9)}T10:00:00`,
      deleted: false,
    }),
  );
}

let state = { table: seedTable(), options: seedOptions(), rows: seed() };

/** 지우지 않은 딜. */
const liveRows = () => state.rows.filter((row) => !row.deleted);

// 타임라인 메모에 붙일 딜이 그 리드의 것인지 메모 목이 묻는다(`salesDealId`). 지운 딜은 없는 것으로 본다.
registerDealLookup((id) => liveRows().find((row) => row.id === id));

const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const dealNotFound = () => error(404, 'SALES_DEAL_NOT_FOUND', '딜을 찾을 수 없습니다.');
const leadNotFound = () => error(404, 'SALES_LEAD_NOT_FOUND', '리드·고객사를 찾을 수 없습니다.');
/** 서버 문구는 고정이다. 어느 단계인지는 화면이 딜 목록으로 센다. */
const stageInUse = () =>
  error(
    400,
    'SALES_DEAL_STAGE_IN_USE',
    '쓰는 딜이 있는 단계는 지울 수 없습니다. 그 딜의 단계를 먼저 바꿔 주세요.',
  );

/** 광고 목 저장소의 계약. 지우는 경로가 없어 늘 찾지만, 저장소를 비운 브라우저에서는 없을 수 있다. */
const contractOf = (id: number | null) =>
  id === null ? undefined : advertisementStore.contracts.find((contract) => contract.id === id);

const contractSummaryOf = (id: number | null): AdminSalesDealContractResponse => {
  const contract = contractOf(id);
  return contract
    ? {
        id: contract.id,
        companyName: contract.companyName,
        recruitmentTitle: contract.recruitmentTitle,
        status: contract.status,
      }
    : null;
};

type Lead = ReturnType<typeof salesBoardRows>[number];
const leadsById = () => new Map(salesBoardRows().map((row) => [row.id, row]));
const ref = (option: { id: number; name: string } | undefined) =>
  serverNull(option ? { id: option.id, name: option.name } : null);
const personOf = (manager: { userId: number; name?: string | null } | undefined) =>
  serverNull(manager ? { userId: manager.userId, name: serverNull(manager.name) } : null);

function toResponse(row: Stored, leads: Map<number, Lead>): AdminSalesDealResponse | null {
  const lead = leads.get(row.salesLeadId);
  if (!lead) return null;
  return {
    id: row.id,
    salesLeadId: row.salesLeadId,
    salesLead: {
      id: lead.id,
      kind: lead.kind,
      companyName: lead.companyName,
      name: serverNull(lead.name),
      title: serverNull(lead.title),
      email: serverNull(lead.email),
      // 리드의 단계는 비울 수 없는 칸이라 늘 있다.
      stage: optionRef(lead.stageOptionId) ?? { id: lead.stageOptionId, name: '' },
      category: ref(optionRef(lead.categoryOptionId)),
      manager: personOf(lead.manager),
      customFields: { ...customFieldsOf(lead.id) },
    },
    name: row.name,
    stageId: row.stageId,
    periodStartDate: serverNull(row.periodStartDate),
    periodEndDate: serverNull(row.periodEndDate),
    manager: personOf(managerOf(row.managerUserId ?? undefined)),
    memo: serverNull(row.memo),
    legacyId: serverNull(row.legacyId),
    payment: {
      amount: serverNull(row.payment.amount),
      paid: row.payment.paid,
      paidDate: serverNull(row.payment.paidDate),
    },
    // 값 모양은 표 문서가 정한다. 생성 타입은 객체로만 적는다.
    customFields: { ...row.customFields } as AdminSalesDealResponse['customFields'],
    advertisementContract: contractSummaryOf(row.advertisementContractId),
    createdAt: row.createdAt,
  };
}

const respond = (row: Stored, status = 200) =>
  HttpResponse.json(ok(toResponse(row, leadsById())), { status });

/** 지운 딜도 찾는다(지우기는 멱등이라 지운 딜에 200 을 준다). 고치기는 `deleted` 를 따로 본다. */
const findRow = (raw: unknown) => state.rows.find((row) => row.id === Number(raw));

/**
 * 어긴 칸. `shape` 는 필수·길이·형식 문제다. 서버는 이것을 Bean Validation 으로 먼저 보고 칸 이름 순 `, ` 로 이은 한 줄로 거절한다
 * (가져오기에서 나머지 문제와 나뉜다).
 */
type Problem = Invalid & { shape?: true };

/** 칸 하나의 값 검사. 맞으면 저장할 값, 틀리면 어긴 칸과 이유. */
type Read<T> = { value: T } | Problem;

function readText(
  field: string,
  raw: unknown,
  max: number,
  required: boolean,
): Read<string | null> {
  if (raw === null || raw === undefined) {
    return required ? { field, reason: '비울 수 없습니다.', shape: true } : { value: null };
  }
  if (typeof raw !== 'string') return { field, reason: '글자여야 합니다.' };
  const trimmed = raw.trim();
  if (required && !trimmed) return { field, reason: '비울 수 없습니다.', shape: true };
  if (trimmed.length > max) return { field, reason: `${max}자 이하여야 합니다.`, shape: true };
  return { value: trimmed || null };
}

function readDate(field: string, raw: unknown): Read<string | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'string' || !isCalendarDate(raw)) {
    return { field, reason: 'YYYY-MM-DD 날짜여야 합니다.' };
  }
  return { value: raw };
}

function readStage(raw: unknown): Read<string> {
  if (raw === null) return { field: 'stageId', reason: '비울 수 없습니다.', shape: true };
  if (typeof raw !== 'string' || !state.options.stages.some((option) => option.id === raw)) {
    return { field: 'stageId', reason: `${String(raw)}는 고를 수 없는 값입니다.` };
  }
  return { value: raw };
}

function readManager(raw: unknown): Read<number | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'number' || !managerOf(raw)) {
    return { field: 'managerUserId', reason: '관리자 회원이 아닙니다.' };
  }
  return { value: raw };
}

/** 결제 칸 검사. 보낸 칸만 `current` 에 합친다. */
function readPayment(raw: unknown, current: SalesDealPayment): Read<SalesDealPayment> {
  if (raw === undefined) return { value: current };
  if (!isRecord(raw)) return { field: 'payment', reason: 'JSON 객체여야 합니다.' };
  const next = { ...current };
  if ('amount' in raw) {
    const { amount } = raw;
    if (
      amount !== null &&
      (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0)
    ) {
      return {
        field: 'payment.amount',
        reason: '0 이상의 정수이거나 null 이어야 합니다.',
        shape: true,
      };
    }
    next.amount = amount;
  }
  if ('paid' in raw) {
    if (typeof raw.paid !== 'boolean') {
      return { field: 'payment.paid', reason: '참·거짓이어야 합니다.' };
    }
    next.paid = raw.paid;
  }
  if ('paidDate' in raw) {
    const date = readDate('payment.paidDate', raw.paidDate);
    if ('field' in date) return date;
    next.paidDate = date.value;
  }
  return { value: next };
}

const EMPTY_PAYMENT: SalesDealPayment = { amount: null, paid: false, paidDate: null };

/**
 * 고정 칸·결제 검사. 보낸 칸만 본다(`current` 가 없으면 만들기라 이름을 보내지 않아도 비운 것으로 본다). 바꿀 칸과 어긴 칸 모두를
 * 검사 순서대로 준다. 기간 끝이 시작보다 앞인지는 `current` 와 합친 값으로 본다.
 */
function checkFields(
  body: Record<string, unknown>,
  current?: Stored,
): { fields: Partial<Fields> & { payment: SalesDealPayment }; invalid: Problem[] } {
  const input = current ? body : { name: null, ...body };
  const fields: Partial<Fields> = {};
  const invalid: Problem[] = [];
  const checks: [keyof Fields, () => Read<unknown>][] = [
    ['name', () => readText('name', input.name, NAME_MAX, true)],
    ['stageId', () => readStage(input.stageId)],
    ['periodStartDate', () => readDate('periodStartDate', input.periodStartDate)],
    ['periodEndDate', () => readDate('periodEndDate', input.periodEndDate)],
    ['managerUserId', () => readManager(input.managerUserId)],
    ['memo', () => readText('memo', input.memo, MEMO_MAX, false)],
    ['legacyId', () => readText('legacyId', input.legacyId, LEGACY_ID_MAX, false)],
  ];
  for (const [key, check] of checks) {
    if (!(key in input)) continue;
    const read = check();
    if ('field' in read) invalid.push(read);
    else Object.assign(fields, { [key]: read.value });
  }
  const payment = readPayment(input.payment, current?.payment ?? EMPTY_PAYMENT);
  if ('field' in payment) invalid.push(payment);
  const start = 'periodStartDate' in fields ? fields.periodStartDate : current?.periodStartDate;
  const end = 'periodEndDate' in fields ? fields.periodEndDate : current?.periodEndDate;
  if (start && end && end < start) {
    invalid.push({ field: 'periodEndDate', reason: '기간 종료일은 시작일보다 앞일 수 없습니다.' });
  }
  return {
    fields: { ...fields, payment: 'field' in payment ? EMPTY_PAYMENT : payment.value },
    invalid,
  };
}

/** 사용자 속성 값 검사. 만들 때 쓴다(`null` 은 버린다). */
function checkCustomFields(raw: unknown): { value: Record<string, unknown> } | Invalid {
  const values = raw ?? {};
  if (!isRecord(values)) return { field: 'customFields', reason: 'JSON 객체여야 합니다.' };
  const wrong = invalidValues(state.table.properties, values);
  if (wrong) {
    return { field: `customFields.${wrong.field.slice('values.'.length)}`, reason: wrong.reason };
  }
  return {
    value: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)),
  };
}

/**
 * 만들 딜 하나(만들기·가져오기 한 행). 맞으면 저장할 딜(id·만든 때 빼고), 틀리면 어긴 칸 모두. 리드가 없거나 숫자가 아니면
 * `salesLeadId` 를, 없는 행이면 `missingLead` 를 표시한다(만들기는 404, 가져오기는 400 으로 답한다).
 */
function readNew(
  body: unknown,
  leads: Map<number, Lead>,
): Omit<Stored, 'id' | 'createdAt' | 'deleted'> | { invalid: Problem[]; missingLead: boolean } {
  if (!isRecord(body)) {
    return { invalid: [{ field: 'body', reason: 'JSON 객체여야 합니다.' }], missingLead: false };
  }
  const { fields, invalid } = checkFields(body);
  const { salesLeadId } = body;
  let missingLead = false;
  if (typeof salesLeadId !== 'number') {
    invalid.unshift({ field: 'salesLeadId', reason: '비울 수 없습니다.', shape: true });
  } else if (!leads.has(salesLeadId)) {
    missingLead = true;
    invalid.push({ field: 'salesLeadId', reason: '없는 리드·고객사입니다.' });
  }
  const custom = checkCustomFields(body.customFields);
  if ('field' in custom) invalid.push(custom);
  if (invalid.length > 0 || 'field' in custom) return { invalid, missingLead };
  return {
    salesLeadId: salesLeadId as number,
    advertisementContractId: null,
    name: fields.name ?? '',
    stageId: fields.stageId ?? state.options.stages[0]?.id ?? '',
    periodStartDate: fields.periodStartDate ?? null,
    periodEndDate: fields.periodEndDate ?? null,
    managerUserId: fields.managerUserId ?? null,
    memo: fields.memo ?? null,
    legacyId: fields.legacyId ?? null,
    payment: fields.payment,
    customFields: custom.value,
  };
}

/** 단계 선택지 목록 검사. */
function readStages(raw: unknown): Read<SalesDealStageOption[]> {
  const field = 'stages';
  if (!Array.isArray(raw) || raw.length === 0) return { field, reason: '비울 수 없습니다.' };
  if (raw.length > MAX_STAGES) return { field, reason: `단계는 ${MAX_STAGES}개 이하여야 합니다.` };
  const ids = new Set<string>();
  const names = new Set<string>();
  const options: SalesDealStageOption[] = [];
  for (const [index, item] of raw.entries()) {
    const at = `${field}[${index}]`;
    if (!isRecord(item)) return { field: at, reason: 'JSON 객체여야 합니다.' };
    const { id, name, excludeFromUnpaid } = item;
    if (typeof id !== 'string' || !id || id.length > OPTION_ID_MAX) {
      return { field: `${at}.id`, reason: `1~${OPTION_ID_MAX}자 글자여야 합니다.` };
    }
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed || trimmed.length > OPTION_NAME_MAX) {
      return { field: `${at}.name`, reason: `1~${OPTION_NAME_MAX}자여야 합니다.` };
    }
    if (ids.has(id)) return { field: `${at}.id`, reason: '겹치는 id 입니다.' };
    if (names.has(trimmed)) return { field: `${at}.name`, reason: '같은 이름이 이미 있습니다.' };
    if (typeof excludeFromUnpaid !== 'boolean') {
      return { field: `${at}.excludeFromUnpaid`, reason: '참·거짓이어야 합니다.' };
    }
    ids.add(id);
    names.add(trimmed);
    options.push({ id, name: trimmed, excludeFromUnpaid });
  }
  return { value: options };
}

const nextId = () => Math.max(0, ...state.rows.map((item) => item.id)) + 1;

const readJson = async (request: Request): Promise<unknown> => request.json().catch(() => null);

const firstInvalid = (invalid: Invalid[]) => {
  const first = invalid[0];
  return first ? badRequest(first.field, first.reason) : undefined;
};

/** 메모에 적는 값. 비면 `없음`, 긴 글은 50자에서 자른다. */
const shown = (value: string | null | undefined) => {
  const text = value?.trim();
  if (!text) return '없음';
  return text.length > 50 ? `${text.slice(0, 50)}…` : text;
};
const wonText = (amount: number | null) =>
  amount === null ? '없음' : `${amount.toLocaleString('ko-KR')}원`;
const stageText = (stageId: string) =>
  state.options.stages.find((option) => option.id === stageId)?.name ?? stageId;
const managerText = (userId: number | null) =>
  userId === null ? '없음' : (managerOf(userId)?.name ?? `회원 ${userId}`);
/** 계약은 서버처럼 `#12 회사명 · 공고명` 이고 자르지 않는다. 저장소에 없는 계약은 `#12` 다. */
const contractText = (id: number | null) => {
  if (id === null) return '없음';
  const contract = contractOf(id);
  return contract ? `#${id} ${contract.companyName} · ${contract.recruitmentTitle}` : `#${id}`;
};
const leadText = (salesLeadId: number) => {
  const lead = leadsById().get(salesLeadId);
  return lead ? [lead.companyName, lead.name].filter(Boolean).join(' ') : `리드 ${salesLeadId}`;
};

/** 사용자 속성 값 하나를 글로. 선택지는 이름, 체크박스는 체크·체크 해제다. */
function customText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '없음';
  const property = state.table.properties.find((item) => item.id === key);
  const optionName = (id: unknown) =>
    property?.options.find((option) => option.id === id)?.name ?? String(id);
  if (typeof value === 'boolean') return value ? '체크' : '체크 해제';
  if (Array.isArray(value)) return value.length ? value.map(optionName).join(', ') : '없음';
  if (property?.type === 'SELECT') return optionName(value);
  return shown(String(value));
}

/** 바뀐 칸 한 줄씩. 결제 완료는 `체크`·`체크 해제` 로만 적는다. */
function changeLines(before: Stored, after: Stored): string[] {
  const lines: string[] = [];
  const line = (label: string, from: string, to: string) => {
    if (from !== to) lines.push(`${label}: ${from} → ${to}`);
  };
  line('이름', before.name, after.name);
  if (before.salesLeadId !== after.salesLeadId) {
    line('리드', leadText(before.salesLeadId), leadText(after.salesLeadId));
  }
  line('단계', stageText(before.stageId), stageText(after.stageId));
  line('기간 시작일', shown(before.periodStartDate), shown(after.periodStartDate));
  line('기간 종료일', shown(before.periodEndDate), shown(after.periodEndDate));
  line('담당자', managerText(before.managerUserId), managerText(after.managerUserId));
  line('금액', wonText(before.payment.amount), wonText(after.payment.amount));
  if (before.payment.paid !== after.payment.paid) {
    lines.push(`결제 완료: ${after.payment.paid ? '체크' : '체크 해제'}`);
  }
  line('결제일', shown(before.payment.paidDate), shown(after.payment.paidDate));
  line('메모', shown(before.memo), shown(after.memo));
  line(
    '광고 계약',
    contractText(before.advertisementContractId),
    contractText(after.advertisementContractId),
  );
  const keys = new Set([...Object.keys(before.customFields), ...Object.keys(after.customFields)]);
  for (const key of keys) {
    const name = state.table.properties.find((item) => item.id === key)?.name ?? key;
    line(name, customText(key, before.customFields[key]), customText(key, after.customFields[key]));
  }
  return lines;
}

/** 딜 변경 메모 내용. 바뀐 칸이 하나면 한 줄, 여럿이면 이름 아래 줄마다. */
const dealNote = (name: string, lines: string[]) =>
  lines.length === 1 ? `딜 '${name}' ${lines[0]}` : [`딜 '${name}'`, ...lines].join('\n');

/** 고치기 전후로 바뀐 것이 있으면 그 딜의 리드(리드를 바꿨으면 옛 리드와 새 리드)에 메모를 남긴다. */
function recordChange(before: Stored, after: Stored): void {
  const lines = changeLines(before, after);
  if (lines.length === 0) return;
  const content = dealNote(after.name, lines);
  appendDealChange(before.salesLeadId, content, after);
  if (after.salesLeadId !== before.salesLeadId) appendDealChange(after.salesLeadId, content, after);
}

const snapshot = (row: Stored): Stored => ({
  ...row,
  payment: { ...row.payment },
  customFields: { ...row.customFields },
});

const contractNotFound = () =>
  error(404, 'ADVERTISEMENT_CONTRACT_NOT_FOUND', '광고 계약을 찾을 수 없습니다.');
const dealAlreadyLinked = () =>
  error(
    409,
    'SALES_DEAL_ADVERTISEMENT_CONTRACT_ALREADY_LINKED',
    '이미 광고 계약이 연결된 딜입니다. 연결을 먼저 해제해 주세요.',
  );

/**
 * 계약 만들기(`POST /advertisement-contracts` 의 `salesDealId`, `./advertisements.ts`)가 딜을 먼저 본다. 없거나 지운 딜은 404
 * `SALES_DEAL_NOT_FOUND`, 리드를 지웠으면 404 `SALES_LEAD_NOT_FOUND`, 이미 계약이 붙은 딜은 409 다(서버는 만든 뒤 되돌리고, 목은
 * 만들기 전에 막는다). 맞으면 계약 회원(그 딜의 리드에 연결한 오공고 회원)과, 만든 계약을 연결하고 메모를 남길 함수를 준다.
 */
export function prepareDealContractLink(
  salesDealId: number,
): { error: Response } | { userId: number | undefined; link: (contractId: number) => void } {
  const row = findRow(salesDealId);
  if (!row || row.deleted) return { error: dealNotFound() };
  if (!leadsById().has(row.salesLeadId)) return { error: leadNotFound() };
  if (row.advertisementContractId !== null) return { error: dealAlreadyLinked() };
  return {
    userId: linkedUserIdOf(row.salesLeadId),
    link: (contractId) => {
      const before = snapshot(row);
      row.advertisementContractId = contractId;
      recordChange(before, row);
    },
  };
}

const BASE = '*/api/v1/admin/sales-deals';

export const salesDealHandlers: HttpHandler[] = [
  http.get(`${BASE}/table`, () => HttpResponse.json(ok(state.table))),

  http.put(`${BASE}/table`, async ({ request }) => {
    const table = readTable(await readJson(request));
    if ('field' in table) return badRequest(table.field, table.reason);
    state.table = table;
    return HttpResponse.json(ok(state.table));
  }),

  http.get(`${BASE}/options`, () => HttpResponse.json(ok(state.options))),

  http.put(`${BASE}/options`, async ({ request }) => {
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const stages = readStages(body.stages);
    if ('field' in stages) return badRequest(stages.field, stages.reason);
    const kept = new Set(stages.value.map((item) => item.id));
    if (liveRows().some((row) => !kept.has(row.stageId))) return stageInUse();
    state.options = { stages: stages.value };
    return HttpResponse.json(ok(state.options));
  }),

  http.post(`${BASE}/imports`, async ({ request }) => {
    const body = await readJson(request);
    const rows = isRecord(body) ? body.rows : undefined;
    if (!Array.isArray(rows) || rows.length === 0) return badRequest('rows', '비울 수 없습니다.');
    if (rows.length > MAX_PER_IMPORT) {
      return badRequest('rows', `한 번에 ${MAX_PER_IMPORT}행까지입니다.`);
    }
    const leads = leadsById();
    const read = rows.map((raw, index) => {
      const result = readNew(raw, leads);
      return 'invalid' in result
        ? result.invalid.map((item) => ({ ...item, field: `rows[${index}].${item.field}` }))
        : result;
    });
    const problems = read.flatMap((item) => (Array.isArray(item) ? item : []));
    const shape = problems.filter((item) => item.shape);
    const text = ({ field, reason }: Invalid) => `[${field}] ${reason}`;
    if (problems.length > 0) {
      return HttpResponse.json(
        {
          status: 400,
          code: 'BAD_REQUEST',
          message:
            shape.length > 0
              ? shape
                  .sort((a, b) => (a.field < b.field ? -1 : a.field > b.field ? 1 : 0))
                  .map(text)
                  .join(', ')
              : problems.map(text).join('\n'),
        },
        { status: 400 },
      );
    }
    const legacyIds = new Set(liveRows().flatMap((row) => row.legacyId ?? []));
    const skippedLegacyIds: string[] = [];
    let createdCount = 0;
    const createdAt = kstNow();
    for (const row of read as Omit<Stored, 'id' | 'createdAt' | 'deleted'>[]) {
      if (row.legacyId && legacyIds.has(row.legacyId)) {
        skippedLegacyIds.push(row.legacyId);
        continue;
      }
      if (row.legacyId) legacyIds.add(row.legacyId);
      state.rows.push({ ...row, id: nextId(), createdAt, deleted: false });
      createdCount += 1;
    }
    return HttpResponse.json(
      ok({ createdCount, skippedCount: skippedLegacyIds.length, skippedLegacyIds }),
    );
  }),

  http.post(`${BASE}/deletions`, async ({ request }) => {
    const body = await readJson(request);
    const ids = isRecord(body) ? body.salesDealIds : undefined;
    if (!Array.isArray(ids) || ids.length === 0) {
      return badRequest('salesDealIds', '비울 수 없습니다.');
    }
    if (ids.length > MAX_PER_DELETE) {
      return badRequest('salesDealIds', `한 번에 ${MAX_PER_DELETE}건까지입니다.`);
    }
    if (!ids.every((id) => typeof id === 'number' && Number.isInteger(id) && id > 0)) {
      return badRequest('salesDealIds', '딜 식별자는 양수여야 합니다.');
    }
    let deletedCount = 0;
    let skippedCount = 0;
    for (const id of new Set(ids)) {
      const row = findRow(id);
      if (!row || row.deleted) {
        skippedCount += 1;
        continue;
      }
      row.deleted = true;
      appendDealChange(row.salesLeadId, dealNote(row.name, ['지움']), row);
      deletedCount += 1;
    }
    return HttpResponse.json(ok({ deletedCount, skippedCount }));
  }),

  http.get(BASE, () => {
    const leads = leadsById();
    const deals = liveRows().flatMap((row) => toResponse(row, leads) ?? []);
    return HttpResponse.json(ok({ deals }));
  }),

  http.post(BASE, async ({ request }) => {
    const read = readNew(await readJson(request), leadsById());
    if ('invalid' in read) {
      const rest = read.invalid.filter((item) => item.field !== 'salesLeadId' || !read.missingLead);
      return firstInvalid(rest) ?? leadNotFound();
    }
    const row: Stored = { ...read, id: nextId(), createdAt: kstNow(), deleted: false };
    state.rows.push(row);
    appendDealChange(row.salesLeadId, dealNote(row.name, ['만듦']), row);
    return respond(row, 201);
  }),

  http.put(`${BASE}/:id/advertisement-contract`, async ({ params, request }) => {
    const row = findRow(params.id);
    if (!row || row.deleted) return dealNotFound();
    if (!leadsById().has(row.salesLeadId)) return leadNotFound();
    const body = await readJson(request);
    const contractId = isRecord(body) ? body.advertisementContractId : undefined;
    if (typeof contractId !== 'number' || !Number.isInteger(contractId)) {
      return badRequest('advertisementContractId', '비울 수 없습니다.');
    }
    if (!contractOf(contractId)) return contractNotFound();
    if (
      liveRows().some(
        (other) => other.id !== row.id && other.advertisementContractId === contractId,
      )
    ) {
      return error(
        409,
        'ADVERTISEMENT_CONTRACT_LINKED_TO_OTHER_DEAL',
        '다른 딜에 연결된 광고 계약입니다.',
      );
    }
    if (row.advertisementContractId === contractId) return respond(row);
    if (row.advertisementContractId !== null) return dealAlreadyLinked();
    const before = snapshot(row);
    row.advertisementContractId = contractId;
    recordChange(before, row);
    return respond(row);
  }),

  http.delete(`${BASE}/:id/advertisement-contract`, ({ params }) => {
    const row = findRow(params.id);
    if (!row || row.deleted) return dealNotFound();
    if (!leadsById().has(row.salesLeadId)) return leadNotFound();
    const before = snapshot(row);
    row.advertisementContractId = null;
    recordChange(before, row);
    return HttpResponse.json(ok(null));
  }),

  http.patch(`${BASE}/:id/custom-fields`, async ({ params, request }) => {
    const row = findRow(params.id);
    if (!row || row.deleted) return dealNotFound();
    if (!leadsById().has(row.salesLeadId)) return leadNotFound();
    const body = await readJson(request);
    if (!isRecord(body) || !isRecord(body.values)) {
      return badRequest('values', 'JSON 객체여야 합니다.');
    }
    const invalid = invalidValues(state.table.properties, body.values);
    if (invalid) return badRequest(invalid.field, invalid.reason);
    const before = snapshot(row);
    const next = { ...row.customFields };
    for (const [key, value] of Object.entries(body.values)) {
      if (value === null) delete next[key];
      else next[key] = value;
    }
    row.customFields = next;
    recordChange(before, row);
    return HttpResponse.json(ok({ salesDealId: row.id, customFields: { ...next } }));
  }),

  http.patch(`${BASE}/:id`, async ({ params, request }) => {
    const row = findRow(params.id);
    if (!row || row.deleted) return dealNotFound();
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const { fields, invalid } = checkFields(body, row);
    const rejected = firstInvalid(invalid);
    if (rejected) return rejected;
    let { salesLeadId } = row;
    if ('salesLeadId' in body) {
      if (typeof body.salesLeadId !== 'number') {
        return badRequest('salesLeadId', '비울 수 없습니다.');
      }
      if (!leadsById().has(body.salesLeadId)) return leadNotFound();
      salesLeadId = body.salesLeadId;
    }
    // 지운 리드에 붙은 딜은 살아 있는 다른 리드로 옮기는 고치기만 받는다.
    if (!leadsById().has(salesLeadId)) return leadNotFound();
    const before = snapshot(row);
    Object.assign(row, fields, { salesLeadId });
    recordChange(before, row);
    return respond(row);
  }),

  http.delete(`${BASE}/:id`, ({ params }) => {
    const row = findRow(params.id);
    if (!row) return dealNotFound();
    if (row.deleted) return HttpResponse.json(ok(null));
    row.deleted = true;
    appendDealChange(row.salesLeadId, dealNote(row.name, ['지움']), row);
    return HttpResponse.json(ok(null));
  }),
];

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesDealStore(): void {
  state = { table: seedTable(), options: seedOptions(), rows: seed() };
}
