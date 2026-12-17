import { http, HttpResponse, type HttpHandler } from 'msw';
import {
  type AdminSalesBoardCardResponseCustomFields,
  type AdminSalesBoardTablePropertyResponse,
  type AdminSalesBoardTableResponse,
  type AdminSalesBoardTableResponseView,
  AdminSalesBoardTablePropertyResponseType,
} from '../../generated/admin/models';
import { enumLabel } from '../../enums';
import { ok } from './paging';
import { salesLeadExists } from './salesLeads';

/**
 * 세일즈 보드 목록 표(노션식, 백엔드 LC-3712). 서버 `SalesBoardTable` 의 검사 규칙을 그대로 따른다.
 *
 * - `GET·PUT /api/v1/admin/sales-board/table` — 표 문서 하나. 속성 정의(`properties`)와 팀 공용 뷰 설정(`view`)을 통째로
 *   읽고 저장한다. 속성은 50개 이하, id 는 `c_` 로 시작하는 42자 이하의 영문·숫자·`_`·`-` 이고 겹치지 않으며, 이름은 앞뒤
 *   공백을 빼고 1~50자(지워 저장)다. 선택지는 100개 이하, id 는 `o_` 로 시작하고 그 속성 안에서 겹치지 않으며, 이름은 1~30자이고
 *   겹치지 않는다. 선택지가 없으면 빈 배열로 저장한다. 뷰는 모양을 보지 않고 JSON 객체인지와 크기(65,536 바이트 이하)만 본다.
 * - `PATCH /api/v1/admin/sales-leads/{salesLeadId}/custom-fields` — 리드 한 행의 값을 합친다. 키는 속성 id, `null` 은 그 키를
 *   지운다(정의에 없는 키도 받는다). 값이 있는 키는 속성 정의에 맞아야 하고, 하나라도 틀리면 아무것도 바꾸지 않는다.
 * - 보드 카드(`GET /sales-board/cards`)와 리드 상세(`GET /sales-leads/{salesLeadId}`)는 `customFields` 를 함께 준다.
 *
 * 검사 실패는 400 `BAD_REQUEST`, message 는 `[properties[0].name] ...`·`[values.c_priority] ...` 모양이다. 속성을 지우거나
 * 타입을 바꿔도 행에 남은 값은 지우지 않는다.
 */

type Property = AdminSalesBoardTablePropertyResponse;
type PropertyType = AdminSalesBoardTablePropertyResponseType;
type CustomFields = Record<string, unknown>;

const PROPERTY_TYPES = new Set<string>(Object.values(AdminSalesBoardTablePropertyResponseType));
const PROPERTY_ID = /^c_[A-Za-z0-9_-]{0,40}$/;
const OPTION_ID = /^o_[A-Za-z0-9_-]{0,40}$/;
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_VIEW_BYTES = 64 * 1024;

/** 값 검사 실패 메시지의 뒤쪽(서버 `SalesBoardTablePropertyType.valueRule`). */
const VALUE_RULES: Record<PropertyType, string> = {
  TEXT: '2000자 이하의 글자여야 합니다.',
  NUMBER: '유한한 수여야 합니다.',
  DATE: 'YYYY-MM-DD 날짜여야 합니다.',
  SELECT: '그 속성 선택지의 id 하나여야 합니다.',
  MULTI_SELECT: '그 속성 선택지 id 의 겹치지 않는 목록(50개 이하)이어야 합니다.',
  CHECKBOX: '참·거짓이어야 합니다.',
  URL: '2048자 이하의 글자여야 합니다.',
};

/**
 * 화면이 어떻게 그리는지 바로 보이도록 사용자 정의 컬럼 셋과 그 값 몇 개를 심어 둔다. `카테고리`(`c_category`)는 리드 기본
 * 카테고리를 옮긴 운영 SQL(2026-12-17, `o_category_<세일즈 옵션 id>`)과 같은 모양이고, 값은 목 리드의 카테고리 이름을 따른다.
 */
function seed(): { table: AdminSalesBoardTableResponse; values: Map<number, CustomFields> } {
  return {
    table: {
      properties: [
        {
          id: 'c_priority',
          name: '우선순위',
          type: 'SELECT',
          options: [
            { id: 'o_high', name: '높음' },
            { id: 'o_mid', name: '보통' },
            { id: 'o_low', name: '낮음' },
          ],
        },
        { id: 'c_budget_checked', name: '예산 확인', type: 'CHECKBOX', options: [] },
        {
          id: 'c_category',
          name: '카테고리',
          type: 'SELECT',
          options: [
            { id: 'o_category_32', name: '교육 플랫폼' },
            { id: 'o_category_33', name: '기업 인하우스' },
            { id: 'o_category_34', name: '대행사' },
            { id: 'o_category_35', name: '부트캠프' },
            { id: 'o_category_36', name: '기타' },
          ],
        },
      ],
      // 저장한 적이 없는 서버처럼 빈 객체다. 화면이 없는 키를 기본값으로 읽는다.
      view: {},
    },
    values: new Map<number, CustomFields>([
      [1, { c_priority: 'o_high', c_budget_checked: true, c_category: 'o_category_32' }],
      [2, { c_priority: 'o_mid' }],
      [3, { c_priority: 'o_low', c_budget_checked: false, c_category: 'o_category_32' }],
      [4, { c_category: 'o_category_36' }],
      [11, { c_category: 'o_category_32' }],
      [17, { c_category: 'o_category_36' }],
    ]),
  };
}

let state = seed();

/**
 * 카드·상세가 싣는 사용자 정의 값. 없으면 빈 객체다. 생성 타입은 값을 객체로 적지만(스펙이 `additionalProperties: object`)
 * 실제 값은 글자·숫자·참거짓·배열이라 여기서 맞춘다.
 */
export const customFieldsOf = (salesLeadId: number) =>
  ({ ...state.values.get(salesLeadId) }) as AdminSalesBoardCardResponseCustomFields;

export const badRequest = (field: string, reason: string) =>
  HttpResponse.json(
    { status: 400, code: 'BAD_REQUEST', message: `[${field}] ${reason}` },
    { status: 400 },
  );

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export type Invalid = { field: string; reason: string };

/** 선택지 목록을 검사하고 이름의 앞뒤 공백을 지운다. */
function readOptions(field: string, raw: unknown): Property['options'] | Invalid {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return { field: `${field}.options`, reason: '목록이어야 합니다.' };
  if (raw.length > 100)
    return { field: `${field}.options`, reason: '선택지는 100개 이하여야 합니다.' };
  const ids = new Set<string>();
  const names = new Set<string>();
  const options: Property['options'] = [];
  for (const [index, option] of (raw as unknown[]).entries()) {
    const at = `${field}.options[${index}]`;
    if (!isRecord(option)) return { field: at, reason: '모양이 틀렸습니다.' };
    const { id, name } = option;
    if (typeof id !== 'string' || !OPTION_ID.test(id)) {
      return {
        field: `${at}.id`,
        reason: '선택지 id는 o_로 시작하는 42자 이하의 영문·숫자·_·-여야 합니다.',
      };
    }
    if (ids.has(id)) return { field: `${at}.id`, reason: `선택지 id ${id}가 겹칩니다.` };
    ids.add(id);
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed.length < 1 || trimmed.length > 30) {
      return {
        field: `${at}.name`,
        reason: '선택지 이름은 앞뒤 공백을 빼고 1자 이상 30자 이하여야 합니다.',
      };
    }
    if (names.has(trimmed)) {
      return { field: `${at}.name`, reason: `선택지 이름 ${trimmed}이(가) 겹칩니다.` };
    }
    names.add(trimmed);
    options.push({ id, name: trimmed });
  }
  return options;
}

/**
 * 저장할 표 문서를 검사한다. 맞으면 저장할 문서(이름 앞뒤 공백 지움), 틀리면 처음 어긴 칸과 이유를 준다. 딜 표 문서
 * (`./salesDeals.ts`)도 같은 규칙이다.
 */
export function readTable(body: unknown): AdminSalesBoardTableResponse | Invalid {
  if (!isRecord(body) || !Array.isArray(body.properties)) {
    return { field: 'properties', reason: '목록이어야 합니다.' };
  }
  if (!isRecord(body.view)) return { field: 'view', reason: 'JSON 객체여야 합니다.' };
  if (body.properties.length > 50) {
    return { field: 'properties', reason: '속성은 50개 이하여야 합니다.' };
  }
  const ids = new Set<string>();
  const properties: Property[] = [];
  for (const [index, property] of (body.properties as unknown[]).entries()) {
    const field = `properties[${index}]`;
    if (!isRecord(property)) return { field, reason: '모양이 틀렸습니다.' };
    const { id, name, type } = property;
    if (typeof id !== 'string' || !PROPERTY_ID.test(id)) {
      return {
        field: `${field}.id`,
        reason: '속성 id는 c_로 시작하는 42자 이하의 영문·숫자·_·-여야 합니다.',
      };
    }
    if (ids.has(id)) return { field: `${field}.id`, reason: `속성 id ${id}가 겹칩니다.` };
    ids.add(id);
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed.length < 1 || trimmed.length > 50) {
      return {
        field: `${field}.name`,
        reason: '속성 이름은 앞뒤 공백을 빼고 1자 이상 50자 이하여야 합니다.',
      };
    }
    if (typeof type !== 'string' || !PROPERTY_TYPES.has(type)) {
      return { field: `${field}.type`, reason: `${String(type)}는 고를 수 없는 값입니다.` };
    }
    const options = readOptions(field, property.options);
    if (!Array.isArray(options)) return options;
    properties.push({ id, name: trimmed, type: type as PropertyType, options });
  }
  if (new TextEncoder().encode(JSON.stringify(body.view)).length > MAX_VIEW_BYTES) {
    return { field: 'view', reason: `뷰 설정은 JSON으로 ${MAX_VIEW_BYTES}바이트 이하여야 합니다.` };
  }
  return { properties, view: body.view as AdminSalesBoardTableResponseView };
}

/** `2026-02-30` 처럼 모양만 맞는 날을 거른다(서버 `LocalDate.parse`). */
export function isCalendarDate(value: string): boolean {
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** 속성 타입에 맞는 값인지(서버 `SalesBoardTableProperty.accepts`). */
function accepts(property: Property, value: unknown): boolean {
  const optionIds = new Set(property.options.map((option) => option.id));
  switch (property.type) {
    case 'TEXT':
      return typeof value === 'string' && value.length <= 2000;
    case 'URL':
      return typeof value === 'string' && value.length <= 2048;
    case 'NUMBER':
      return typeof value === 'number' && Number.isFinite(value);
    case 'DATE':
      return typeof value === 'string' && DATE_VALUE.test(value) && isCalendarDate(value);
    case 'SELECT':
      return typeof value === 'string' && optionIds.has(value);
    case 'MULTI_SELECT':
      return (
        Array.isArray(value) &&
        value.length <= 50 &&
        new Set(value).size === value.length &&
        value.every((id) => typeof id === 'string' && optionIds.has(id))
      );
    case 'CHECKBOX':
      return typeof value === 'boolean';
  }
}

/**
 * 합칠 값을 그 표 문서의 속성 정의로 검사한다. `null` 은 지우기라 정의에 없는 키여도 받는다. 처음 어긴 값을 준다. 딜 표의
 * 사용자 정의 값도 같은 규칙이다.
 */
export function invalidValues(
  properties: Property[],
  values: Record<string, unknown>,
): Invalid | undefined {
  const byId = new Map(properties.map((property) => [property.id, property]));
  for (const [key, value] of Object.entries(values)) {
    if (value === null) continue;
    const field = `values.${key}`;
    const property = byId.get(key);
    if (!property) return { field, reason: '표 문서에 없는 속성입니다.' };
    if (!accepts(property, value)) {
      const label = enumLabel('SalesBoardTablePropertyType', property.type);
      return {
        field,
        reason: `${label} 속성에 맞지 않는 값입니다. ${VALUE_RULES[property.type]}`,
      };
    }
  }
  return undefined;
}

export const salesTableHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-board/table', () => HttpResponse.json(ok(state.table))),

  http.put('*/api/v1/admin/sales-board/table', async ({ request }) => {
    const table = readTable(await request.json());
    if ('field' in table) return badRequest(table.field, table.reason);
    state.table = table;
    return HttpResponse.json(ok(state.table));
  }),

  http.patch(
    '*/api/v1/admin/sales-leads/:salesLeadId/custom-fields',
    async ({ params, request }) => {
      const salesLeadId = Number(params.salesLeadId);
      if (!salesLeadExists(salesLeadId)) {
        return HttpResponse.json(
          { status: 404, code: 'SALES_LEAD_NOT_FOUND', message: '리드·고객사를 찾을 수 없습니다.' },
          { status: 404 },
        );
      }
      const body: unknown = await request.json();
      if (!isRecord(body) || !isRecord(body.values)) {
        return badRequest('values', 'JSON 객체여야 합니다.');
      }
      const invalid = invalidValues(state.table.properties, body.values);
      if (invalid) return badRequest(invalid.field, invalid.reason);
      const next: CustomFields = { ...state.values.get(salesLeadId) };
      for (const [key, value] of Object.entries(body.values)) {
        if (value === null) delete next[key];
        else next[key] = value;
      }
      state.values.set(salesLeadId, next);
      return HttpResponse.json(ok({ salesLeadId, customFields: customFieldsOf(salesLeadId) }));
    },
  ),
];

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesTableStore(): void {
  state = seed();
}
