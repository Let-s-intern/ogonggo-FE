import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesOptionRefResponse,
  AdminSalesOptionResponse,
  AdminSalesOptionResponseKind,
  CreateAdminSalesOptionRequest,
  ReplaceAdminSalesOptionOrderRequest,
  UpdateAdminSalesOptionRequest,
} from '../../generated/admin/models';
import { ok } from './paging';

/**
 * 세일즈 옵션(`/api/v1/admin/sales-options`, 백엔드 LC-3705). 단계·첫 연락 수단·메모 채널·추가 연락수단·카테고리를
 * 운영자가 고치는 선택지다.
 *
 * 경로·요청·응답은 `ogonggo-api-admin` 의 `/v3/api-docs` 그대로다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 * - 시작 값은 백엔드 SQL(`docs/schema/2026-12-07-lc-3705-sales-option.sql`)과 같은 이름·순서이고, id 는 그 SQL 이 넣는 순서대로 1~22 다.
 *   카테고리(LC-3706)는 그 뒤 23~27 이다(배포 전 SQL 이 넣는 다섯).
 * - 목록은 종류 정의 순서(단계, 첫 연락 수단, 메모 채널, 추가 연락수단, 카테고리), 그 안에서 정렬 순서다. 지운 옵션은 빠진다.
 * - 이름은 앞뒤 공백을 지운 1~30자. 같은 종류의 지우지 않은 옵션과 같으면 409. 지운 옵션의 이름은 다시 쓸 수 있다.
 * - 순서 변경은 그 종류의 지우지 않은 id 전부를 한 번씩 받는다. 고정 첫 단계(`시작 전`)는 맨 앞이어야 한다.
 * - 삭제는 소프트 삭제다. 이미 지운 옵션이면 200, 쓰는 행이나 메모가 있으면 409, 고정 첫 단계면 400 이다(서버와 같은 순서로 본다).
 * - 쓰는 수(`usageCount`)는 리드 목이 넘겨 주는 함수로 그때그때 센다. 이 파일이 리드 목을 부르면 서로를 부르게 된다.
 *
 * 메모리에만 두어 새로고침하면 처음으로 돌아간다.
 */

export type SalesOptionKind = AdminSalesOptionResponseKind;

export interface SalesOption {
  id: number;
  kind: SalesOptionKind;
  name: string;
  sortOrder: number;
  fixedFirst: boolean;
  deleted: boolean;
}

/** 종류 정의 순서. 시작 값 id 가 이 순서로 붙는다. */
const KIND_ORDER: SalesOptionKind[] = [
  'STAGE',
  'SOURCE',
  'NOTE_CHANNEL',
  'CONTACT_CHANNEL',
  'CATEGORY',
];

/** 목록이 돌려주고 고칠 수 있는 종류. 목록이 이 순서로 종류를 묶는다. */
const LISTED_KINDS: SalesOptionKind[] = KIND_ORDER;

/** 백엔드 시작 값 SQL 의 이름. 넣는 순서가 곧 id 순서다. */
const SEED: Record<SalesOptionKind, string[]> = {
  STAGE: ['시작 전', '컨택', '응답', '미팅·제안', '보류', '컨택 실패', '완료'],
  SOURCE: ['콜드 메일', '콜드콜', '링크드인 DM', '리서치', '기타'],
  NOTE_CHANNEL: ['통화', '이메일', '비대면 미팅', '대면 미팅', '문자·메신저', '기타'],
  CONTACT_CHANNEL: ['이메일', '전화', '링크드인', '기타'],
  CATEGORY: ['교육 플랫폼', '기업 인하우스', '대행사', '부트캠프', '기타'],
};

const MAX_NAME_LENGTH = 30;

function seed(): { options: SalesOption[]; nextId: number } {
  const options: SalesOption[] = [];
  for (const kind of KIND_ORDER) {
    SEED[kind].forEach((name, sortOrder) => {
      options.push({
        id: options.length + 1,
        kind,
        name,
        sortOrder,
        fixedFirst: kind === 'STAGE' && sortOrder === 0,
        deleted: false,
      });
    });
  }
  return { options, nextId: options.length + 1 };
}

let store = seed();

/**
 * 시작 값의 id. 리드·메모 시드가 이름으로 옵션을 고를 때 쓴다. 운영자가 이름을 바꿔도 시드는 흔들리지 않게 저장소가 아니라
 * 시작 값에서 찾는다.
 */
export function seedOptionId(kind: SalesOptionKind, name: string): number {
  let id = 0;
  for (const each of KIND_ORDER) {
    const index = SEED[each].indexOf(name);
    if (each === kind && index >= 0) return id + index + 1;
    id += SEED[each].length;
  }
  throw new Error(`시작 값에 없는 옵션: ${kind} ${name}`);
}

/** 그 종류의 지우지 않은 옵션. 정렬 순서대로 준다. */
export const liveOptionsOf = (kind: SalesOptionKind): SalesOption[] =>
  store.options
    .filter((option) => option.kind === kind && !option.deleted)
    .sort((a, b) => a.sortOrder - b.sortOrder);

/** 리드·메모가 고를 수 있는 옵션. 없거나 지웠거나 다른 종류면 undefined. */
export const selectableOption = (kind: SalesOptionKind, id: number): SalesOption | undefined =>
  store.options.find((option) => option.id === id && option.kind === kind && !option.deleted);

/** 고정 첫 단계(`시작 전`). 새 행의 기본 단계다. */
export const fixedFirstStage = (): SalesOption => {
  const stage = store.options.find((option) => option.fixedFirst);
  if (!stage) throw new Error('고정 첫 단계가 없습니다.');
  return stage;
};

/** 응답의 `{ id, name }`. 고른 뒤 지운 옵션도 이름을 보여 준다(쓰는 옵션은 지울 수 없어 목에서는 생기지 않는다). */
export function optionRef(id: number | undefined): AdminSalesOptionRefResponse | undefined {
  if (id === undefined) return undefined;
  const option = store.options.find((item) => item.id === id);
  return option ? { id: option.id, name: option.name } : undefined;
}

/** 메모 채널처럼 여러 개 고른 옵션을 옵션 순서로 준다. */
export function optionRefsInOrder(ids: number[]): AdminSalesOptionRefResponse[] {
  return store.options
    .filter((option) => ids.includes(option.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map(({ id, name }) => ({ id, name }));
}

/** 옵션 고르기가 막힐 때. 리드·메모 목이 같이 쓴다. */
export const optionUnavailable = () =>
  HttpResponse.json(
    { status: 400, code: 'SALES_OPTION_UNAVAILABLE', message: '고를 수 없는 옵션입니다.' },
    { status: 400 },
  );

const optionError = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const optionNotFound = () =>
  optionError(404, 'SALES_OPTION_NOT_FOUND', '세일즈 옵션을 찾을 수 없습니다.');
const nameDuplicated = () =>
  optionError(409, 'SALES_OPTION_NAME_DUPLICATED', '같은 종류에 같은 이름의 옵션이 있습니다.');
const fixedFirstLocked = () =>
  optionError(400, 'SALES_OPTION_FIXED_FIRST', '시작 단계는 지우거나 옮길 수 없습니다.');
const badRequest = (message: string) => optionError(400, 'BAD_REQUEST', message);

const isKind = (value: unknown): value is SalesOptionKind =>
  LISTED_KINDS.includes(value as SalesOptionKind);
const kindUnavailable = () => badRequest('[kind] 고를 수 없는 값입니다.');

/** 이름 검사. 문제가 없으면 앞뒤 공백을 지운 이름을 준다. */
function normalizeName(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_NAME_LENGTH ? trimmed : undefined;
}

const isDuplicated = (kind: SalesOptionKind, name: string, exceptId?: number) =>
  liveOptionsOf(kind).some((option) => option.id !== exceptId && option.name === name);

/** 옵션 하나의 쓰는 수. 리드 목이 리드 행·타임라인 메모를 보고 센다. */
export type UsageCountOf = (option: SalesOption) => number;

export function salesOptionHandlers(usageCountOf: UsageCountOf): HttpHandler[] {
  const toResponse = (option: SalesOption): AdminSalesOptionResponse => ({
    id: option.id,
    kind: option.kind,
    name: option.name,
    sortOrder: option.sortOrder,
    fixedFirst: option.fixedFirst,
    usageCount: usageCountOf(option),
  });

  return [
    http.get('*/api/v1/admin/sales-options', ({ request }) => {
      // 빈 값은 보내지 않은 것과 같다.
      const kind = new URL(request.url).searchParams.get('kind') || undefined;
      if (kind !== undefined && !isKind(kind)) return badRequest('[kind] 고를 수 없는 값입니다.');
      const kinds = kind !== undefined && isKind(kind) ? [kind] : LISTED_KINDS;
      const items = kinds.flatMap((each) => liveOptionsOf(each)).map(toResponse);
      return HttpResponse.json(ok({ items }));
    }),

    http.post('*/api/v1/admin/sales-options', async ({ request }) => {
      const body = (await request.json()) as CreateAdminSalesOptionRequest;
      if (!isKind(body.kind)) return badRequest('[kind] 고를 수 없는 값입니다.');
      const name = normalizeName(body.name);
      if (!name) return badRequest(`[name] 1자 이상 ${MAX_NAME_LENGTH}자 이하여야 합니다.`);
      if (isDuplicated(body.kind, name)) return nameDuplicated();
      const last = liveOptionsOf(body.kind).at(-1);
      const option: SalesOption = {
        id: store.nextId++,
        kind: body.kind,
        name,
        sortOrder: last ? last.sortOrder + 1 : 0,
        fixedFirst: false,
        deleted: false,
      };
      store.options.push(option);
      return HttpResponse.json(ok(toResponse(option)), { status: 201 });
    }),

    http.put('*/api/v1/admin/sales-options/order', async ({ request }) => {
      const body = (await request.json()) as ReplaceAdminSalesOptionOrderRequest;
      if (!isKind(body.kind)) return badRequest('[kind] 고를 수 없는 값입니다.');
      const ids = Array.isArray(body.salesOptionIds) ? body.salesOptionIds : [];
      if (ids.length === 0) return badRequest('[salesOptionIds] 비울 수 없습니다.');
      // 서버처럼 없거나 지운 id 가 섞여 있으면 먼저 404 다.
      if (ids.some((id) => !store.options.some((option) => option.id === id && !option.deleted))) {
        return optionNotFound();
      }
      const live = liveOptionsOf(body.kind);
      const liveIds = new Set(live.map((option) => option.id));
      if (
        ids.length !== live.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !liveIds.has(id))
      ) {
        return optionError(
          400,
          'SALES_OPTION_ORDER_MISMATCH',
          '순서를 바꿀 때는 그 종류의 옵션을 모두 한 번씩 보내야 합니다.',
        );
      }
      const fixedFirst = live.find((option) => option.fixedFirst);
      if (fixedFirst && ids[0] !== fixedFirst.id) return fixedFirstLocked();
      ids.forEach((id, index) => {
        const option = live.find((item) => item.id === id);
        if (option) option.sortOrder = index;
      });
      return HttpResponse.json(ok({ items: liveOptionsOf(body.kind).map(toResponse) }));
    }),

    http.patch('*/api/v1/admin/sales-options/:salesOptionId', async ({ params, request }) => {
      const option = store.options.find(
        (item) => item.id === Number(params.salesOptionId) && !item.deleted,
      );
      if (!option) return optionNotFound();
      if (!isKind(option.kind)) return kindUnavailable();
      const body = (await request.json()) as UpdateAdminSalesOptionRequest;
      const name = normalizeName(body.name);
      if (!name) return badRequest(`[name] 1자 이상 ${MAX_NAME_LENGTH}자 이하여야 합니다.`);
      if (isDuplicated(option.kind, name, option.id)) return nameDuplicated();
      // 고정 첫 단계도 이름은 바꿀 수 있다.
      option.name = name;
      return HttpResponse.json(ok(toResponse(option)));
    }),

    http.delete('*/api/v1/admin/sales-options/:salesOptionId', ({ params }) => {
      const option = store.options.find((item) => item.id === Number(params.salesOptionId));
      if (!option) return optionNotFound();
      if (!isKind(option.kind)) return kindUnavailable();
      if (option.deleted) return HttpResponse.json(ok(null));
      // 서버는 쓰는 수를 먼저 보고, 그다음 도메인이 고정 첫 단계를 막는다.
      if (usageCountOf(option) > 0) {
        return optionError(
          409,
          'SALES_OPTION_IN_USE',
          '쓰고 있는 카드나 메모가 있어 지울 수 없습니다.',
        );
      }
      if (option.fixedFirst) return fixedFirstLocked();
      option.deleted = true;
      return HttpResponse.json(ok(null));
    }),
  ];
}

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesOptionStore(): void {
  store = seed();
}
