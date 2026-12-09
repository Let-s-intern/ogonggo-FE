import { http, HttpResponse, type HttpHandler } from 'msw';
import type { AdminSalesBoardTableResponse } from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES, USER_MEMBER_FIXTURES } from '../fixtures/admin-member';
import {
  LEGACY_DEAL_STATUS,
  REVENUE_PROPERTY,
  type StoredContract,
} from '../fixtures/advertisement-contracts';
import { advertisementStore, saveAdvertisementStore } from '../fixtures/advertisement-exposures';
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
 * 광고 계약의 매출 칸(BE 없음, 이 목이 Push 2 BE 의 계약 초안이다. PRD `prd-sales-contract-revenue.md` 3장).
 *
 * 매출의 기준은 광고 계약 하나다. 어드민이 계약을 직접 추가하고(`MANUAL`), 모든 계약을 리드·고객사 행에 잇고, 매출 표의
 * 사용자 속성을 단다. 계약 저장소는 광고 목과 같이 쓴다(`../fixtures/advertisement-exposures.ts`). 매출 표 문서만 여기 메모리에
 * 둔다.
 *
 * 경로(모두 `/api/v1/admin/advertisement-contracts` 아래)
 * - `GET /revenue` → `{ contracts }`. 광고 신청·직접 추가 계약 전부(모든 상태). 비즈니스 공고 등록 계약은 빠진다. 거르기·집계는
 *   화면이 한다.
 * - `POST /manual` → 만든 줄. `companyName`·`recruitmentTitle` 필수, `status` 없으면 신청. 선택: `paymentAmount`,
 *   `periodStartDate`·`periodEndDate`, `memo`, `salesLeadId`, `legacyId`(겹치면 409), `customFields`.
 * - `PATCH /{id}/manual` → 바꾼 줄. 직접 추가 계약만(아니면 409 `ADVERTISEMENT_CONTRACT_NOT_MANUAL`). 보낸 칸만 바꾸고 `null` 은
 *   비운다(회사명·계약 이름·상태는 비울 수 없음).
 * - `DELETE /{id}` → `null`. 직접 추가 계약만(아니면 409).
 * - `PATCH /{id}/sales-lead` `{ salesLeadId }` → 바꾼 줄. 모든 계약. `null` 은 연결을 지운다(광고 신청 계약은 회원 연결로 돌아감).
 * - `PATCH /{id}/custom-fields` `{ values }` → `{ contractId, customFields }`. 리드 표와 같은 합치기 규칙.
 * - `GET·PUT /table` → 매출 표 문서. 리드 표 문서(`./salesTable.ts`)와 모양·검사가 같다.
 * - `POST /manual/imports` `{ rows }` → `{ createdCount, skippedCount, skippedLegacyIds }`. 행은 `POST /manual` 본문과 같고
 *   2,000행까지. 한 행이라도 틀리면 아무것도 만들지 않고 400 의 message 에 어긴 칸을 한 줄씩(`[rows[3].paymentAmount] ...`)
 *   준다. 옛 딜 id 가 이미 있거나 앞 행과 겹치는 행은 건너뛴다.
 *
 * 줄의 리드 연결(`salesLead`): 저장한 `salesLeadId` 가 살아 있는 행이면 그 행(`matchedBy: SAVED`), 아니고 광고 신청 계약이면 계약
 * 회원을 연결 회원으로 둔 행(여럿이면 id 가 작은 행, `MEMBER`), 그것도 없으면 `null`. 직접 추가 계약은 저장값만 본다.
 *
 * 기간: 직접 추가는 저장값, 광고 신청은 계약 상품의 가장 이른 시작일~가장 늦은 종료일(없으면 `null`). 매출 월 규칙은 화면이 정한다.
 *
 * 검사 실패는 400 `BAD_REQUEST`(`[field] reason`), 없는 계약·리드는 404 다.
 */

const CONTRACTS = '*/api/v1/admin/advertisement-contracts';

type ContractStatus = StoredContract['status'];
const STATUSES: readonly string[] = ['REQUESTED', 'NEGOTIATING', 'APPROVED', 'REJECTED'];

const COMPANY_NAME_MAX = 150;
const TITLE_MAX = 255;
const MEMO_MAX = 2000;
const LEGACY_ID_MAX = 100;
const MAX_PER_IMPORT = 2000;

/** 리드·고객사 행 요약. 매출 표의 리드 칸(기본으로 숨김)이 읽는다. */
export interface ContractSalesLeadSummary {
  id: number;
  kind: 'LEAD' | 'CUSTOMER';
  companyName: string;
  name: string | null;
  title: string | null;
  email: string | null;
  stage: { id: number; name: string } | null;
  category: { id: number; name: string } | null;
  manager: { userId: number; name: string | null } | null;
  /** 세일즈 보드 목록 표의 사용자 정의 값. */
  customFields: Record<string, unknown>;
  /** 저장한 연결(`SAVED`)인지 계약 회원으로 찾은 행(`MEMBER`)인지. */
  matchedBy: 'SAVED' | 'MEMBER';
}

/** `GET /revenue` 한 줄(계약 초안). 없는 값은 `null` 이다. */
export interface AdminContractRevenueResponse {
  id: number;
  source: 'APPLICATION_FORM' | 'MANUAL';
  status: ContractStatus;
  companyName: string;
  /** 계약 이름. 광고 신청은 공고명이다. */
  recruitmentTitle: string;
  paymentAmount: number | null;
  /** 계약 회원. `displayName` 은 기관명, 없으면 이름, 없으면 이메일. 비회원·직접 추가 계약은 `null`. */
  member: { userId: number; displayName: string } | null;
  /** 저장한 연결 리드·고객사 행. */
  salesLeadId: number | null;
  salesLead: ContractSalesLeadSummary | null;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  customFields: Record<string, unknown>;
  registeredAt: string;
  updatedAt: string;
}

/** 옛 대시보드의 유형·구분·결제 여부·계산서 상태와 옛 딜 상태(세부 상태)를 사용자 속성으로 심는다. */
function seedTable(): AdminSalesBoardTableResponse {
  return {
    properties: [
      {
        id: REVENUE_PROPERTY.type,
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
        id: REVENUE_PROPERTY.segment,
        name: '구분',
        type: 'SELECT',
        options: [
          { id: 'o_b2b', name: 'B2B' },
          { id: 'o_b2u', name: 'B2U' },
        ],
      },
      { id: REVENUE_PROPERTY.paid, name: '결제 여부', type: 'CHECKBOX', options: [] },
      {
        id: REVENUE_PROPERTY.invoice,
        name: '계산서 상태',
        type: 'SELECT',
        options: [
          { id: 'o_planned', name: '예정' },
          { id: 'o_issued', name: '완료' },
          { id: 'o_card', name: '카드 결제' },
        ],
      },
      {
        id: REVENUE_PROPERTY.detailStatus,
        name: '세부 상태',
        type: 'SELECT',
        options: Object.values(LEGACY_DEAL_STATUS).map(({ option, label }) => ({
          id: option,
          name: label,
        })),
      },
    ],
    view: {},
  };
}

let table = seedTable();

const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);

const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const contractNotFound = () =>
  error(404, 'ADVERTISEMENT_CONTRACT_NOT_FOUND', '광고 계약을 찾을 수 없습니다.');
const leadNotFound = () => error(404, 'SALES_LEAD_NOT_FOUND', '리드·고객사를 찾을 수 없습니다.');
const notManual = () =>
  error(409, 'ADVERTISEMENT_CONTRACT_NOT_MANUAL', '직접 추가한 계약만 고치거나 지울 수 있습니다.');
const legacyIdTaken = (legacyId: string) =>
  error(
    409,
    'ADVERTISEMENT_CONTRACT_LEGACY_ID_TAKEN',
    `옛 딜 id ${legacyId} 는 다른 계약이 쓰고 있습니다.`,
  );

const isManual = (contract: StoredContract) => contract.source === 'MANUAL';

const findContract = (raw: unknown) => {
  const id = Number(raw);
  return advertisementStore.contracts.find((contract) => contract.id === id);
};

type Lead = ReturnType<typeof salesBoardRows>[number];
const leadsById = () => new Map(salesBoardRows().map((row) => [row.id, row]));
const ref = (option: { id: number; name: string } | undefined) =>
  option ? { id: option.id, name: option.name } : null;

/** 계약 회원의 표시 이름. 기관명, 없으면 이름, 없으면 이메일. 모르는 회원이면 `회원 {id}`. */
function memberOf(userId: number | undefined): AdminContractRevenueResponse['member'] {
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

/** 저장한 연결, 없으면(광고 신청만) 계약 회원을 연결 회원으로 둔 행. */
function leadOf(
  contract: StoredContract,
  leads: Map<number, Lead>,
): { lead: Lead; matchedBy: 'SAVED' | 'MEMBER' } | undefined {
  const saved = contract.salesLeadId == null ? undefined : leads.get(contract.salesLeadId);
  if (saved) return { lead: saved, matchedBy: 'SAVED' };
  if (contract.source !== 'APPLICATION_FORM' || contract.userId === undefined) return undefined;
  const member = [...leads.values()]
    .filter((row) => row.linkedUserId === contract.userId)
    .sort((a, b) => a.id - b.id)[0];
  return member ? { lead: member, matchedBy: 'MEMBER' } : undefined;
}

function toRow(contract: StoredContract, leads: Map<number, Lead>): AdminContractRevenueResponse {
  const found = leadOf(contract, leads);
  const manual = isManual(contract);
  const starts = contract.products.flatMap((product) => product.startDate ?? []).sort();
  const ends = contract.products.flatMap((product) => product.endDate ?? []).sort();
  return {
    id: contract.id,
    source: manual ? 'MANUAL' : 'APPLICATION_FORM',
    status: contract.status,
    companyName: contract.companyName,
    recruitmentTitle: contract.recruitmentTitle,
    paymentAmount: contract.paymentAmount ?? null,
    member: memberOf(contract.userId),
    salesLeadId: contract.salesLeadId ?? null,
    salesLead: found
      ? {
          id: found.lead.id,
          kind: found.lead.kind,
          companyName: found.lead.companyName,
          name: found.lead.name ?? null,
          title: found.lead.title ?? null,
          email: found.lead.email ?? null,
          stage: ref(optionRef(found.lead.stageOptionId)),
          category: ref(optionRef(found.lead.categoryOptionId)),
          manager: found.lead.manager
            ? { userId: found.lead.manager.userId, name: found.lead.manager.name ?? null }
            : null,
          customFields: { ...customFieldsOf(found.lead.id) },
          matchedBy: found.matchedBy,
        }
      : null,
    periodStartDate: manual ? (contract.periodStartDate ?? null) : (starts[0] ?? null),
    periodEndDate: manual ? (contract.periodEndDate ?? null) : (ends.at(-1) ?? null),
    memo: manual ? (contract.memo ?? null) : null,
    legacyId: manual ? (contract.legacyId ?? null) : null,
    customFields: { ...contract.customFields },
    registeredAt: contract.registeredAt,
    updatedAt: contract.updatedAt,
  };
}

const respond = (contract: StoredContract) => HttpResponse.json(ok(toRow(contract, leadsById())));

/** 칸 하나의 값 검사. 맞으면 저장할 값, 틀리면 어긴 칸과 이유. */
type Read<T> = { value: T } | Invalid;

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
    return { field: 'paymentAmount', reason: '0 이상의 정수이거나 null 이어야 합니다.' };
  }
  return { value: raw };
}

function readStatus(raw: unknown): Read<ContractStatus> {
  if (typeof raw !== 'string' || !STATUSES.includes(raw)) {
    return { field: 'status', reason: `${String(raw)}는 고를 수 없는 값입니다.` };
  }
  return { value: raw as ContractStatus };
}

function readLead(raw: unknown, leads: Map<number, Lead>): Read<number | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'number' || !leads.has(raw)) {
    return { field: 'salesLeadId', reason: '없는 리드·고객사입니다.' };
  }
  return { value: raw };
}

/** 직접 추가 계약에서 고치는 칸. */
type ManualFields = Pick<
  StoredContract,
  'companyName' | 'recruitmentTitle' | 'status' | 'paymentAmount'
> &
  Pick<
    Required<StoredContract>,
    'salesLeadId' | 'periodStartDate' | 'periodEndDate' | 'memo' | 'legacyId'
  >;

/**
 * 직접 추가 칸 검사. 보낸 칸만 본다(`creating` 이면 회사명·계약 이름은 보내지 않아도 비운 것으로 본다). 바꿀 칸과 어긴 칸
 * 모두를 검사 순서대로 준다. 기간 끝이 시작보다 앞인지는 `current` 와 합친 값으로 본다.
 */
function checkManual(
  body: Record<string, unknown>,
  leads: Map<number, Lead>,
  current?: Partial<ManualFields>,
): { fields: Partial<ManualFields>; invalid: Invalid[] } {
  const fields: Partial<ManualFields> = {};
  const invalid: Invalid[] = [];
  const input = current ? body : { companyName: null, recruitmentTitle: null, ...body };
  const checks: [keyof ManualFields, () => Read<unknown>][] = [
    ['companyName', () => readText('companyName', input.companyName, COMPANY_NAME_MAX, true)],
    [
      'recruitmentTitle',
      () => readText('recruitmentTitle', input.recruitmentTitle, TITLE_MAX, true),
    ],
    ['status', () => readStatus(input.status)],
    ['paymentAmount', () => readAmount(input.paymentAmount)],
    ['periodStartDate', () => readDate('periodStartDate', input.periodStartDate)],
    ['periodEndDate', () => readDate('periodEndDate', input.periodEndDate)],
    ['memo', () => readText('memo', input.memo, MEMO_MAX, false)],
    ['legacyId', () => readText('legacyId', input.legacyId, LEGACY_ID_MAX, false)],
    ['salesLeadId', () => readLead(input.salesLeadId, leads)],
  ];
  for (const [key, check] of checks) {
    if (!(key in input)) continue;
    const read = check();
    if ('field' in read) invalid.push(read);
    else Object.assign(fields, { [key]: read.value });
  }
  const start = 'periodStartDate' in fields ? fields.periodStartDate : current?.periodStartDate;
  const end = 'periodEndDate' in fields ? fields.periodEndDate : current?.periodEndDate;
  if (start && end && end < start) {
    invalid.push({ field: 'periodEndDate', reason: '기간 종료일은 시작일보다 앞일 수 없습니다.' });
  }
  return { fields, invalid };
}

/** 사용자 속성 값 검사. 만들 때 쓴다(`null` 은 버린다). */
function checkCustomFields(raw: unknown): { value: Record<string, unknown> } | Invalid {
  const values = raw ?? {};
  if (!isRecord(values)) return { field: 'customFields', reason: 'JSON 객체여야 합니다.' };
  const wrong = invalidValues(table.properties, values);
  if (wrong) {
    return { field: `customFields.${wrong.field.slice('values.'.length)}`, reason: wrong.reason };
  }
  return {
    value: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)),
  };
}

/** 만들 계약 하나. 맞으면 저장할 계약(id 빼고), 틀리면 어긴 칸 모두. */
function readNewManual(
  body: unknown,
  leads: Map<number, Lead>,
): Omit<StoredContract, 'id'> | Invalid[] {
  if (!isRecord(body)) return [{ field: 'body', reason: 'JSON 객체여야 합니다.' }];
  const { fields, invalid } = checkManual(body, leads);
  const custom = checkCustomFields(body.customFields);
  if ('field' in custom) invalid.push(custom);
  if (invalid.length > 0 || 'field' in custom) return invalid;
  const now = kstNow();
  return {
    source: 'MANUAL',
    status: fields.status ?? 'REQUESTED',
    promotionTarget: null,
    companyName: fields.companyName ?? '',
    recruitmentTitle: fields.recruitmentTitle ?? '',
    categories: [],
    ...(fields.paymentAmount == null ? {} : { paymentAmount: fields.paymentAmount }),
    salesLeadId: fields.salesLeadId ?? null,
    periodStartDate: fields.periodStartDate ?? null,
    periodEndDate: fields.periodEndDate ?? null,
    memo: fields.memo ?? null,
    legacyId: fields.legacyId ?? null,
    customFields: custom.value,
    registeredAt: now,
    updatedAt: now,
    products: [],
  };
}

const nextId = () => Math.max(0, ...advertisementStore.contracts.map((item) => item.id)) + 1;

const legacyOwner = (legacyId: string) =>
  advertisementStore.contracts.find((contract) => contract.legacyId === legacyId);

const readJson = async (request: Request): Promise<unknown> => request.json().catch(() => null);

const firstInvalid = (invalid: Invalid[]) => {
  const first = invalid[0];
  return first ? badRequest(first.field, first.reason) : undefined;
};

export const contractRevenueHandlers: HttpHandler[] = [
  http.get(`${CONTRACTS}/revenue`, () => {
    const leads = leadsById();
    const contracts = advertisementStore.contracts
      .filter((contract) => contract.source !== 'COMPANY_POSTING')
      .map((contract) => toRow(contract, leads));
    return HttpResponse.json(ok({ contracts }));
  }),

  http.get(`${CONTRACTS}/table`, () => HttpResponse.json(ok(table))),

  http.put(`${CONTRACTS}/table`, async ({ request }) => {
    const next = readTable(await readJson(request));
    if ('field' in next) return badRequest(next.field, next.reason);
    table = next;
    return HttpResponse.json(ok(table));
  }),

  http.post(`${CONTRACTS}/manual/imports`, async ({ request }) => {
    const body = await readJson(request);
    const rows = isRecord(body) ? body.rows : undefined;
    if (!Array.isArray(rows) || rows.length === 0) return badRequest('rows', '비울 수 없습니다.');
    if (rows.length > MAX_PER_IMPORT) {
      return badRequest('rows', `한 번에 ${MAX_PER_IMPORT}행까지입니다.`);
    }
    const leads = leadsById();
    const read = rows.map((raw, index) => {
      const result = readNewManual(raw, leads);
      return Array.isArray(result)
        ? result.map((item) => ({ field: `rows[${index}].${item.field}`, reason: item.reason }))
        : result;
    });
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
    const legacyIds = new Set(advertisementStore.contracts.flatMap((item) => item.legacyId ?? []));
    const skippedLegacyIds: string[] = [];
    let createdCount = 0;
    for (const contract of read as Omit<StoredContract, 'id'>[]) {
      if (contract.legacyId && legacyIds.has(contract.legacyId)) {
        skippedLegacyIds.push(contract.legacyId);
        continue;
      }
      if (contract.legacyId) legacyIds.add(contract.legacyId);
      advertisementStore.contracts.push({ ...contract, id: nextId() });
      createdCount += 1;
    }
    saveAdvertisementStore();
    return HttpResponse.json(
      ok({ createdCount, skippedCount: skippedLegacyIds.length, skippedLegacyIds }),
    );
  }),

  http.post(`${CONTRACTS}/manual`, async ({ request }) => {
    const leads = leadsById();
    const read = readNewManual(await readJson(request), leads);
    if (Array.isArray(read)) return firstInvalid(read)!;
    if (read.legacyId && legacyOwner(read.legacyId)) return legacyIdTaken(read.legacyId);
    const contract: StoredContract = { ...read, id: nextId() };
    advertisementStore.contracts.push(contract);
    saveAdvertisementStore();
    return respond(contract);
  }),

  http.patch(`${CONTRACTS}/:contractId/manual`, async ({ params, request }) => {
    const contract = findContract(params.contractId);
    if (!contract) return contractNotFound();
    if (!isManual(contract)) return notManual();
    const body = await readJson(request);
    if (!isRecord(body)) return badRequest('body', 'JSON 객체여야 합니다.');
    const { fields, invalid } = checkManual(body, leadsById(), {
      periodStartDate: contract.periodStartDate ?? null,
      periodEndDate: contract.periodEndDate ?? null,
    });
    const rejected = firstInvalid(invalid);
    if (rejected) return rejected;
    if (fields.legacyId) {
      const owner = legacyOwner(fields.legacyId);
      if (owner && owner !== contract) return legacyIdTaken(fields.legacyId);
    }
    const { paymentAmount, ...rest } = fields;
    Object.assign(contract, rest, { updatedAt: kstNow() });
    if ('paymentAmount' in fields) contract.paymentAmount = paymentAmount ?? undefined;
    saveAdvertisementStore();
    return respond(contract);
  }),

  http.patch(`${CONTRACTS}/:contractId/sales-lead`, async ({ params, request }) => {
    const contract = findContract(params.contractId);
    if (!contract) return contractNotFound();
    const body = await readJson(request);
    if (!isRecord(body) || !('salesLeadId' in body)) {
      return badRequest('salesLeadId', '숫자나 null 을 보내 주세요.');
    }
    const { salesLeadId } = body;
    if (salesLeadId !== null) {
      if (typeof salesLeadId !== 'number') {
        return badRequest('salesLeadId', '숫자나 null 을 보내 주세요.');
      }
      if (!leadsById().has(salesLeadId)) return leadNotFound();
    }
    contract.salesLeadId = salesLeadId;
    contract.updatedAt = kstNow();
    saveAdvertisementStore();
    return respond(contract);
  }),

  http.patch(`${CONTRACTS}/:contractId/custom-fields`, async ({ params, request }) => {
    const contract = findContract(params.contractId);
    if (!contract) return contractNotFound();
    const body = await readJson(request);
    if (!isRecord(body) || !isRecord(body.values)) {
      return badRequest('values', 'JSON 객체여야 합니다.');
    }
    const invalid = invalidValues(table.properties, body.values);
    if (invalid) return badRequest(invalid.field, invalid.reason);
    const next = { ...contract.customFields };
    for (const [key, value] of Object.entries(body.values)) {
      if (value === null) delete next[key];
      else next[key] = value;
    }
    contract.customFields = next;
    saveAdvertisementStore();
    return HttpResponse.json(ok({ contractId: contract.id, customFields: { ...next } }));
  }),

  http.delete(`${CONTRACTS}/:contractId`, ({ params }) => {
    const contract = findContract(params.contractId);
    if (!contract) return contractNotFound();
    if (!isManual(contract)) return notManual();
    advertisementStore.contracts = advertisementStore.contracts.filter((item) => item !== contract);
    saveAdvertisementStore();
    return HttpResponse.json(ok(null));
  }),
];

/** 테스트에서 표 문서를 처음 상태로 돌린다. */
export function resetContractRevenueTable(): void {
  table = seedTable();
}
