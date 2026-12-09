import { http, HttpResponse, type HttpHandler } from 'msw';
import type { AdminSalesBoardCardResponseCustomFields } from '../../generated/admin/models';
import { ok } from './paging';
import { salesLeadExists } from './salesLeads';

/**
 * 세일즈 보드 목록 표(노션식). **백엔드가 아직 없다.** 이 핸들러의 요청·응답 모양이 백엔드에 넘길 계약이다.
 *
 * - `GET·PUT /api/v1/admin/sales-board/table` — 표 문서 하나(JSON). 사용자가 만든 컬럼 정의(`properties`)와 팀이 함께 보는
 *   뷰 설정(`view`: 컬럼 순서·숨김·정렬·필터)을 통째로 읽고 통째로 저장한다. 서버는 한 행(JSON 컬럼)에 그대로 두면 된다.
 * - `PATCH /api/v1/admin/sales-leads/{salesLeadId}/custom-fields` — 리드 한 행의 사용자 정의 값(`sales_lead.custom_fields`,
 *   JSON)을 합친다. 키는 컬럼 id, `null` 은 그 키를 지운다. 응답은 합친 뒤의 값 전부다.
 * - 보드 카드(`GET /sales-board/cards`)와 리드 상세(`GET /sales-leads/{salesLeadId}`)는 `customFields` 를 함께 준다.
 *
 * 컬럼을 지워도 행에 남은 그 키는 서버가 지우지 않아도 된다. 화면은 정의에 없는 키를 읽지 않는다.
 */

const PROPERTY_TYPES = new Set([
  'text',
  'number',
  'date',
  'select',
  'multiSelect',
  'checkbox',
  'url',
]);

interface MockProperty {
  id: string;
  name: string;
  type: string;
  options?: { id: string; name: string }[];
}

interface MockTable {
  properties: MockProperty[];
  view: {
    order: string[];
    hidden: string[];
    sorts: { key: string; direction: 'asc' | 'desc' }[];
    filters: { id: string; key: string; operator: string; value?: string }[];
    widths?: Record<string, number>;
  };
}

type CustomFields = Record<string, unknown>;

/** 화면이 어떻게 그리는지 바로 보이도록 사용자 정의 컬럼 둘과 그 값 몇 개를 심어 둔다. 첫 연락 수단은 처음부터 숨긴다. */
function seed(): { table: MockTable; values: Map<number, CustomFields> } {
  return {
    table: {
      properties: [
        {
          id: 'c_priority',
          name: '우선순위',
          type: 'select',
          options: [
            { id: 'o_high', name: '높음' },
            { id: 'o_mid', name: '보통' },
            { id: 'o_low', name: '낮음' },
          ],
        },
        { id: 'c_budget_checked', name: '예산 확인', type: 'checkbox' },
      ],
      view: { order: [], hidden: [], sorts: [], filters: [] },
    },
    values: new Map([
      [1, { c_priority: 'o_high', c_budget_checked: true }],
      [2, { c_priority: 'o_mid' }],
      [3, { c_priority: 'o_low', c_budget_checked: false }],
    ]),
  };
}

let state = seed();

/**
 * 보드 카드가 싣는 사용자 정의 값. 없으면 빈 객체다. 생성 타입은 값을 객체로 적지만(스펙이 `additionalProperties: object`)
 * 실제 값은 글자·숫자·참거짓·배열이라 여기서 맞춘다.
 */
export const customFieldsOf = (salesLeadId: number) =>
  ({ ...state.values.get(salesLeadId) }) as AdminSalesBoardCardResponseCustomFields;

const badRequest = (message: string) =>
  HttpResponse.json({ status: 400, code: 'BAD_REQUEST', message }, { status: 400 });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 저장할 표 문서를 검사한다. 문제가 있으면 메시지를 준다. */
function invalidTable(body: unknown): string | undefined {
  if (!isRecord(body) || !Array.isArray(body.properties) || !isRecord(body.view)) {
    return '[properties]·[view] 가 필요합니다.';
  }
  const ids = new Set<string>();
  for (const property of body.properties as unknown[]) {
    if (!isRecord(property)) return '[properties] 모양이 틀렸습니다.';
    const { id, name, type } = property;
    if (typeof id !== 'string' || !id) return '[properties.id] 가 필요합니다.';
    if (ids.has(id)) return `[properties.id] ${id} 가 겹칩니다.`;
    ids.add(id);
    if (typeof name !== 'string' || !name.trim() || name.length > 50) {
      return '[properties.name] 1자 이상 50자 이하여야 합니다.';
    }
    if (typeof type !== 'string' || !PROPERTY_TYPES.has(type)) {
      return `[properties.type] ${String(type)} 는 고를 수 없는 값입니다.`;
    }
  }
  return undefined;
}

export const salesTableHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-board/table', () => HttpResponse.json(ok(state.table))),

  http.put('*/api/v1/admin/sales-board/table', async ({ request }) => {
    const body: unknown = await request.json();
    const message = invalidTable(body);
    if (message) return badRequest(message);
    state.table = body as MockTable;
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
      if (!isRecord(body) || !isRecord(body.values)) return badRequest('[values] 가 필요합니다.');
      const next: CustomFields = { ...state.values.get(salesLeadId) };
      for (const [key, value] of Object.entries(body.values)) {
        if (value === null) delete next[key];
        else next[key] = value;
      }
      state.values.set(salesLeadId, next);
      return HttpResponse.json(ok({ salesLeadId, customFields: next }));
    },
  ),
];

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesTableStore(): void {
  state = seed();
}
