import type {
  ContractStatus,
  ImportManualContractRow,
} from '@/entities/sales-revenue/model/revenueContract';
import {
  type CustomFields,
  type PropertyType,
  type SalesTable,
  type SalesTableProperty,
  newId,
} from '@/entities/sales-table/model/types';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { normalizeDate, type ParsedCsv } from '@/shared/lib/csv';
import { cleanCell, splitNameTitle } from '@/shared/lib/csvCleanup';

/**
 * 매출 CSV 가져오기의 순수 함수들. 가져온 행은 직접 추가 계약이 된다(PRD `prd-sales-contract-revenue.md` 3장). 읽기
 * (`shared/lib/csv`) → 열 매핑 → 값 매핑 → 표 문서 계획 → 변환 → 리드 연결 → 요청 행이다.
 *
 * 열 매핑의 값(가져올 곳)은 글자 하나로 적는다.
 * - `field:<칸>` 고정 칸(이름·금액·상태·기간·메모·옛 딜 id). 한 칸에 원본 열 하나.
 * - `link:<칸>` 연결용(회사명·담당자 이름·이메일). 기존 리드·고객사 행을 찾거나 새 고객사를 만들 때 쓴다. 회사명은 연결한 행이
 *   없을 때 계약의 회사명이 된다.
 * - `prop:<속성 id>` 매출 표 문서의 기존 사용자 속성. `new` 는 새 속성이고 이름·타입은 `newProperties` 에 둔다.
 * - `memo+` 메모 끝에 `열 이름: 값` 한 줄로 덧붙이기. 여러 열이 같이 고른다.
 * - `null` 가져오지 않음.
 *
 * 값 매핑은 상태 열과 선택·다중 선택 속성 열에만 있다. 상태는 계약 상태(못 정하면 `null`, 그 행은 오류), 속성은 선택지
 * id 이거나 `NEW_OPTION`(가져올 때 그 이름으로 선택지를 만든다)이다.
 *
 * 새 속성·선택지는 가져오기 직전에 표 문서에 먼저 저장한다(`planTable`). 계획한 표와 바뀐 매핑으로 변환하므로 미리보기와 보내는
 * 행이 같다.
 */

export const NEW_PROPERTY = 'new';
export const MEMO_APPEND = 'memo+';
/** 값 매핑의 특별한 값. 가져올 때 원본 값 이름으로 선택지를 만든다. */
export const NEW_OPTION = '+new';

export type FixedField =
  | 'name'
  | 'amount'
  | 'status'
  | 'periodStartDate'
  | 'periodEndDate'
  | 'memo'
  | 'legacyId';
export type LinkField = 'company' | 'contact' | 'email';

export const FIXED_FIELDS: readonly { key: FixedField; label: string; aliases: string[] }[] = [
  { key: 'name', label: '계약 이름', aliases: ['name', '이름', '건명', '매출명', '딜 이름'] },
  { key: 'amount', label: '결제 금액', aliases: ['amount', '금액', '매출액'] },
  { key: 'status', label: '상태', aliases: ['status'] },
  { key: 'periodStartDate', label: '기간 시작일', aliases: ['period_start', '시작일'] },
  { key: 'periodEndDate', label: '기간 종료일', aliases: ['period_end', '종료일'] },
  { key: 'memo', label: '메모', aliases: ['memo', '비고', 'comm_notes'] },
  { key: 'legacyId', label: '옛 딜 id', aliases: ['legacy_id'] },
];

export const LINK_FIELDS: readonly { key: LinkField; label: string; aliases: string[] }[] = [
  { key: 'company', label: '회사명', aliases: ['회사', 'company', '고객 회사명'] },
  { key: 'contact', label: '담당자 이름', aliases: ['contact_person', '고객 담당자'] },
  { key: 'email', label: '이메일', aliases: ['email', 'contact_email', '고객 이메일'] },
];

export const fieldTarget = (key: FixedField) => `field:${key}`;
export const linkTarget = (key: LinkField) => `link:${key}`;
export const propertyTarget = (id: string) => `prop:${id}`;
const STATUS_TARGET = fieldTarget('status');

export interface RevenueCsvMapping {
  /** 원본 헤더 → 가져올 곳. */
  columns: Record<string, string | null>;
  /** 가져올 곳이 `new` 인 헤더의 새 속성 이름·타입. */
  newProperties: Record<string, { name: string; type: PropertyType }>;
  /** 원본 헤더 → (원본 값 → 선택지 id 또는 `NEW_OPTION`, 상태는 못 정하면 `null`). */
  values: Record<string, Record<string, string | null>>;
  /** 이름이 빈 행을 채울 원본 열. 첫 열(유형)이 비면 `이름 없음` 이다. */
  nameFallback: string[];
}

export const EMPTY_MAPPING: RevenueCsvMapping = {
  columns: {},
  newProperties: {},
  values: {},
  nameFallback: [],
};

const normalize = (value: string) => value.toLowerCase().replace(/[\s_-]/g, '');

const propertyOf = (table: SalesTable, target: string | null | undefined) =>
  target?.startsWith('prop:')
    ? table.properties.find((property) => property.id === target.slice('prop:'.length))
    : undefined;

const isChoiceType = (type: PropertyType) => type === 'SELECT' || type === 'MULTI_SELECT';

/** 이 열이 값 매핑을 갖는지와 그 열의 선택지 종류. */
function choiceKind(
  table: SalesTable,
  mapping: RevenueCsvMapping,
  header: string,
): 'status' | 'property' | null {
  const target = mapping.columns[header];
  if (target === STATUS_TARGET) return 'status';
  if (target === NEW_PROPERTY) {
    const type = mapping.newProperties[header]?.type;
    return type && isChoiceType(type) ? 'property' : null;
  }
  const property = propertyOf(table, target);
  return property && isChoiceType(property.type) ? 'property' : null;
}

/** 원본 셀 하나를 선택지 값들로. 다중 선택은 쉼표·세미콜론으로 나눈다. */
function choiceValues(raw: string, multi: boolean): string[] {
  const value = cleanCell(raw);
  if (!value) return [];
  if (!multi) return [value];
  return [
    ...new Set(
      value
        .split(/[,;]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

const isMulti = (table: SalesTable, mapping: RevenueCsvMapping, header: string) => {
  const target = mapping.columns[header];
  if (target === NEW_PROPERTY) return mapping.newProperties[header]?.type === 'MULTI_SELECT';
  return propertyOf(table, target)?.type === 'MULTI_SELECT';
};

/**
 * 옛 대시보드 딜 상태 라벨 → 계약 상태(PRD 3장 대응표). 시작 전은 신청, 논의 진행 중은 협의 중, 사업 진행 중·광고 완료·보고
 * 완료·완료는 승인, Drop·Fail 은 반려다. 원래 값은 프리셋이 `세부 상태` 속성으로 남긴다(`withDetailStatus`).
 */
const LEGACY_STATUS: Record<string, ContractStatus> = {
  '시작 전': 'REQUESTED',
  '논의 진행 중': 'NEGOTIATING',
  '사업 진행 중': 'APPROVED',
  '광고 완료': 'APPROVED',
  '보고 완료': 'APPROVED',
  완료: 'APPROVED',
  Drop: 'REJECTED',
  Fail: 'REJECTED',
};

/** 상태 선택지(계약 상태 4개). */
export type StatusOption = { id: string; name: string };

function directStatus(statuses: readonly StatusOption[], raw: string): string | null {
  const key = normalize(raw);
  const byName = statuses.find((option) => normalize(option.name) === key);
  if (byName) return byName.id;
  const legacy = Object.entries(LEGACY_STATUS).find(([label]) => normalize(label) === key)?.[1];
  return legacy && statuses.some((option) => option.id === legacy) ? legacy : null;
}

/**
 * 값 매핑을 지금 열 매핑에 맞춘다. 원본 값마다 이미 고른 것은 두고, 없으면 이름이 같은 선택지(대소문자·공백 무시)를 고른다.
 * 상태가 맞는 선택지가 없으면 `null`, 속성은 `NEW_OPTION` 이다. 열 매핑을 고칠 때마다 부른다.
 */
export function syncRevenueValues(
  parsed: ParsedCsv,
  mapping: RevenueCsvMapping,
  table: SalesTable,
  statuses: readonly StatusOption[],
): RevenueCsvMapping['values'] {
  const values: RevenueCsvMapping['values'] = {};
  parsed.headers.forEach((header, index) => {
    const kind = choiceKind(table, mapping, header);
    if (!kind) return;
    const property = propertyOf(table, mapping.columns[header]);
    const multi = isMulti(table, mapping, header);
    const map: Record<string, string | null> = {};
    for (const row of parsed.rows) {
      for (const raw of choiceValues(row[index] ?? '', multi)) {
        if (raw in map) continue;
        const kept = mapping.values[header]?.[raw];
        if (kept !== undefined && kept !== null) {
          map[raw] = kept;
        } else if (kind === 'status') {
          map[raw] = directStatus(statuses, raw);
        } else {
          map[raw] =
            property?.options.find((option) => normalize(option.name) === normalize(raw))?.id ??
            NEW_OPTION;
        }
      }
    }
    values[header] = map;
  });
  return values;
}

/** 이름이 같은 기존 속성이면 그 속성, 없으면 새 속성으로 둔다. */
function propertyByName(
  table: SalesTable,
  header: string,
  name: string,
  type: PropertyType,
  mapping: RevenueCsvMapping,
) {
  const existing = table.properties.find((property) => property.name === name);
  if (existing) {
    mapping.columns[header] = propertyTarget(existing.id);
  } else {
    mapping.columns[header] = NEW_PROPERTY;
    mapping.newProperties[header] = { name, type };
  }
}

/** 옛 대시보드 딜 내보내기의 헤더. 이것이 모두 있으면 옛 딜 파일로 보고 프리셋을 쓴다. */
const LEGACY_DEAL_HEADERS = ['id', 'client_id', 'type', 'status', 'amount', 'quarter'];

export const isLegacyDealFile = (headers: readonly string[]) =>
  LEGACY_DEAL_HEADERS.every((header) => headers.includes(header));

/** 옛 딜 상태를 옮겨 담는 열. 옛 딜 파일이면 `status` 를 그대로 베껴 붙이고, 프리셋이 `세부 상태` 속성에 짝짓는다. */
export const DETAIL_STATUS_HEADER = '세부 상태';

/**
 * 옛 딜 파일에 `세부 상태` 열을 붙인다. `status` 열 하나는 계약 상태(4개)로 바뀌므로, 원래 값(`광고 완료` 등)을 남길 열을 따로
 * 둔다. 이미 있으면 그대로 둔다.
 */
export function withDetailStatus(parsed: ParsedCsv): ParsedCsv {
  const at = parsed.headers.indexOf('status');
  if (at < 0 || parsed.headers.includes(DETAIL_STATUS_HEADER)) return parsed;
  return {
    headers: [...parsed.headers, DETAIL_STATUS_HEADER],
    rows: parsed.rows.map((row) => [...row, row[at] ?? '']),
  };
}

/** 옛 고객 id 열. 있으면 옛 고객 파일(`clients_rows.csv`)을 함께 올려 회사명·담당자·이메일을 채울 수 있다. */
export const CLIENT_ID_HEADER = 'client_id';

/** 옛 고객 파일에서 가져와 붙이는 열. 프리셋이 연결용 칸에 짝짓는다. */
export const MERGED_HEADERS = {
  company: '고객 회사명',
  contact: '고객 담당자',
  email: '고객 이메일',
} as const;

/** 옛 딜 파일의 열 → 속성 이름·타입. 이름이 같은 속성이 있으면 그것을 쓴다. */
const LEGACY_PROPERTIES: Record<string, { name: string; type: PropertyType }> = {
  type: { name: '유형', type: 'SELECT' },
  segment: { name: '구분', type: 'SELECT' },
  paid: { name: '결제 여부', type: 'CHECKBOX' },
  invoice_status: { name: '계산서 상태', type: 'SELECT' },
  quarter: { name: '분기', type: 'SELECT' },
  owner: { name: '담당자', type: 'SELECT' },
  [DETAIL_STATUS_HEADER]: { name: '세부 상태', type: 'SELECT' },
};

const LEGACY_FIELDS: Record<string, string> = {
  id: fieldTarget('legacyId'),
  name: fieldTarget('name'),
  status: fieldTarget('status'),
  amount: fieldTarget('amount'),
  period_start: fieldTarget('periodStartDate'),
  period_end: fieldTarget('periodEndDate'),
  comm_notes: fieldTarget('memo'),
  statement: MEMO_APPEND,
  quote: MEMO_APPEND,
  [MERGED_HEADERS.company]: linkTarget('company'),
  [MERGED_HEADERS.contact]: linkTarget('contact'),
  [MERGED_HEADERS.email]: linkTarget('email'),
};

/**
 * 처음 열 매핑. 옛 딜 파일이면 프리셋(유형·구분·결제 여부·계산서 상태·분기·담당자·세부 상태는 속성으로, 이름이 비면
 * `유형 분기`)이고,
 * 아니면 헤더 이름이 칸 이름·별칭·기존 속성 이름과 같은 열만 짝짓는다(대소문자·공백·`_`·`-` 무시).
 */
export function guessRevenueMapping(headers: string[], table: SalesTable): RevenueCsvMapping {
  const mapping: RevenueCsvMapping = {
    columns: {},
    newProperties: {},
    values: {},
    nameFallback: [],
  };
  for (const header of headers) mapping.columns[header] = null;
  if (isLegacyDealFile(headers)) {
    for (const header of headers) {
      const property = LEGACY_PROPERTIES[header];
      if (property) propertyByName(table, header, property.name, property.type, mapping);
      else mapping.columns[header] = LEGACY_FIELDS[header] ?? null;
    }
    mapping.nameFallback = ['type', 'quarter'].filter((header) => headers.includes(header));
    return mapping;
  }
  const used = new Set<string>();
  const targets = [
    ...FIXED_FIELDS.map((field) => ({
      target: fieldTarget(field.key),
      names: [field.label, ...field.aliases],
    })),
    ...LINK_FIELDS.map((field) => ({
      target: linkTarget(field.key),
      names: [field.label, ...field.aliases],
    })),
    ...table.properties.map((property) => ({
      target: propertyTarget(property.id),
      names: [property.name],
    })),
  ];
  for (const header of headers) {
    const key = normalize(header);
    const found = targets.find(
      ({ target, names }) => !used.has(target) && names.some((name) => normalize(name) === key),
    );
    if (found) {
      mapping.columns[header] = found.target;
      used.add(found.target);
    }
  }
  return mapping;
}

/**
 * 옛 고객 파일을 옛 딜 파일에 붙인다. 딜의 `client_id` 로 고객의 `id` 를 찾아 회사명(`name`)·담당자(`contact_person`)·
 * 이메일(`contact_email`)을 `MERGED_HEADERS` 세 열로 붙인다. 이미 붙인 파일이면 그 열을 바꾼다. 찾은 행 수를 함께 준다.
 */
export function mergeClients(
  deals: ParsedCsv,
  clients: ParsedCsv,
): { parsed: ParsedCsv; matched: number } {
  const column = (name: string) => clients.headers.indexOf(name);
  const [idAt, nameAt, contactAt, emailAt] = ['id', 'name', 'contact_person', 'contact_email'].map(
    column,
  ) as [number, number, number, number];
  const byId = new Map(
    idAt < 0 ? [] : clients.rows.map((row) => [cleanCell(row[idAt] ?? ''), row] as const),
  );
  const clientAt = deals.headers.indexOf(CLIENT_ID_HEADER);
  const merged = Object.values(MERGED_HEADERS) as string[];
  const keep = deals.headers
    .map((header, index) => ({ header, index }))
    .filter(({ header }) => !merged.includes(header));
  const cell = (row: readonly string[] | undefined, at: number) =>
    row && at >= 0 ? cleanCell(row[at] ?? '') : '';
  let matched = 0;
  const rows = deals.rows.map((row) => {
    const id = clientAt < 0 ? '' : cleanCell(row[clientAt] ?? '');
    const client = id ? byId.get(id) : undefined;
    if (client) matched += 1;
    return [
      ...keep.map(({ index }) => row[index] ?? ''),
      cell(client, nameAt),
      cell(client, contactAt),
      cell(client, emailAt),
    ];
  });
  return { parsed: { headers: [...keep.map(({ header }) => header), ...merged], rows }, matched };
}

/**
 * 새 속성·선택지를 표 문서에 넣은 계획. 새 속성 열은 만든 속성을 가리키게 바꾸고, `NEW_OPTION` 은 만든 선택지 id 로 바꾼 매핑을
 * 준다. 이름이 같은 선택지가 이미 있으면 그것을 쓴다(선택지 이름은 30자까지). 바꿀 것이 없으면 `changed` 가 거짓이다.
 */
export function planTable(
  table: SalesTable,
  mapping: RevenueCsvMapping,
): { table: SalesTable; mapping: RevenueCsvMapping; changed: boolean } {
  let changed = false;
  const properties: SalesTableProperty[] = table.properties.map((property) => ({
    ...property,
    options: [...property.options],
  }));
  const columns = { ...mapping.columns };
  const values: RevenueCsvMapping['values'] = {};
  for (const [header, target] of Object.entries(mapping.columns)) {
    let property = propertyOf({ ...table, properties }, target);
    if (target === NEW_PROPERTY) {
      const spec = mapping.newProperties[header];
      if (!spec) {
        columns[header] = null;
        continue;
      }
      property = { id: newId('c'), name: spec.name.trim() || header, type: spec.type, options: [] };
      properties.push(property);
      columns[header] = propertyTarget(property.id);
      changed = true;
    }
    const map = mapping.values[header];
    if (!map) continue;
    values[header] = { ...map };
    if (!property || !isChoiceType(property.type)) continue;
    for (const [raw, option] of Object.entries(map)) {
      if (option !== NEW_OPTION) continue;
      const name = raw.trim().slice(0, 30);
      let found = property.options.find((item) => item.name === name);
      if (!found) {
        found = { id: newId('o'), name };
        property.options.push(found);
        changed = true;
      }
      values[header][raw] = found.id;
    }
  }
  return {
    table: { ...table, properties },
    mapping: { ...mapping, columns, newProperties: {}, values },
    changed,
  };
}

/** 연결용 칸. 기존 행을 찾거나 새 고객사를 만들 때 쓴다. */
export interface RevenueLinkInput {
  companyName: string;
  contactName: string;
  title: string;
  email: string;
}

export interface ConvertedRevenueRow {
  /** 원본 행 순서(빈 줄을 뺀 0부터). */
  index: number;
  link: RevenueLinkInput;
  row: Omit<ImportManualContractRow, 'salesLeadId' | 'companyName'>;
  /** 서버가 거절할 것을 화면이 먼저 찾은 것. 있으면 그 행은 빼고 보낸다. */
  errors: string[];
}

/** 메모 끝에 붙이는 JSON 열의 이름. 옛 딜의 견적·거래명세다. */
const JSON_LABELS: Record<string, string> = { quote: '견적', statement: '거래명세' };

/**
 * 메모 끝 덧붙이기 한 줄. 옛 대시보드의 견적·거래명세 JSON(`lines` 목록이 있는 객체)은 `견적: 항목 N개, 결제 방법 X` 로 줄인다.
 * 그 밖의 값은 `열 이름: 값` 이다.
 */
export function memoLine(header: string, value: string): string {
  if (value.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { lines?: unknown }).lines)
      ) {
        const { lines, pay_method: payMethod } = parsed as {
          lines: unknown[];
          pay_method?: unknown;
        };
        const pay =
          typeof payMethod === 'string' && payMethod.trim()
            ? `, 결제 방법 ${payMethod.trim()}`
            : '';
        return `${JSON_LABELS[header] ?? header}: 항목 ${lines.length}개${pay}`;
      }
    } catch {
      // JSON 이 아니면 글자 그대로 붙인다.
    }
  }
  return `${header}: ${value}`;
}

const TRUE_WORDS = new Set(['true', '1', 'y', 'yes', 'o', 'v', '예', '참']);
const FALSE_WORDS = new Set(['false', '0', 'n', 'no', 'x', '아니오', '거짓']);

const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};

/** 사용자 속성 값 하나. 못 읽으면 `error`. */
function propertyValue(
  property: SalesTableProperty,
  raw: string,
  map: Record<string, string | null> | undefined,
  thisYear: number,
): { value: unknown } | { error: string } {
  const label = property.name;
  switch (property.type) {
    case 'TEXT':
    case 'URL':
      return { value: raw };
    case 'NUMBER': {
      const number = Number(raw.replace(/[,\s원]/g, ''));
      return Number.isFinite(number) ? { value: number } : { error: `${label} 숫자 아님` };
    }
    case 'DATE': {
      const date = normalizeDate(raw, thisYear);
      return isCalendarDate(date) ? { value: date } : { error: `${label} 날짜 아님` };
    }
    case 'CHECKBOX': {
      const word = raw.toLowerCase();
      if (TRUE_WORDS.has(word)) return { value: true };
      if (FALSE_WORDS.has(word)) return { value: false };
      return { error: `${label} 참·거짓 아님` };
    }
    case 'SELECT':
    case 'MULTI_SELECT': {
      const ids = choiceValues(raw, property.type === 'MULTI_SELECT').map((item) => map?.[item]);
      const known = new Set(property.options.map((option) => option.id));
      if (ids.some((id) => !id || !known.has(id))) return { error: `${label} 값을 고르지 못함` };
      return { value: property.type === 'SELECT' ? ids[0] : ids };
    }
  }
}

/**
 * 매핑대로 바꾼 행. 계획한 표(`planTable`)와 그 매핑으로 부른다.
 * - 계약 이름이 비면 `nameFallback` 열 값을 띄어 잇는다(`광고 대행 2026-4Q`). 첫 열도 비면 `이름 없음`.
 * - 금액은 쉼표·`원` 을 뗀 0 이상의 정수다. 0 은 0 이고 빈 칸은 `null`.
 * - 상태가 빈 칸이면 첫 상태(신청), 열이 없어도 첫 상태다.
 * - 메모는 메모 칸 아래에 덧붙이기 열을 한 줄씩 잇는다.
 */
export function convertRevenueRows(
  parsed: ParsedCsv,
  mapping: RevenueCsvMapping,
  table: SalesTable,
  statuses: readonly StatusOption[],
  thisYear: number,
): ConvertedRevenueRow[] {
  const at = (target: string) =>
    parsed.headers.findIndex((header) => mapping.columns[header] === target);
  const fixed = Object.fromEntries(
    FIXED_FIELDS.map((field) => [field.key, at(fieldTarget(field.key))]),
  ) as Record<FixedField, number>;
  const links = Object.fromEntries(
    LINK_FIELDS.map((field) => [field.key, at(linkTarget(field.key))]),
  ) as Record<LinkField, number>;
  const statusHeader = fixed.status >= 0 ? parsed.headers[fixed.status]! : '';
  const appended = parsed.headers
    .map((header, index) => ({ header, index }))
    .filter(({ header }) => mapping.columns[header] === MEMO_APPEND);
  const propertyColumns = parsed.headers.flatMap((header, index) => {
    const property = propertyOf(table, mapping.columns[header]);
    return property ? [{ header, index, property }] : [];
  });
  const fallbackIndexes = mapping.nameFallback.map((header) => parsed.headers.indexOf(header));

  return parsed.rows.map((source, index) => {
    const cell = (column: number) => (column < 0 ? '' : cleanCell(source[column] ?? ''));
    const errors: string[] = [];

    let name = cell(fixed.name);
    if (!name) {
      const parts = fallbackIndexes.map(cell);
      name = parts[0] ? parts.filter(Boolean).join(' ') : '이름 없음';
    }

    const rawAmount = cell(fixed.amount).replace(/[,\s원]/g, '');
    let amount: number | null = null;
    if (rawAmount) {
      if (/^\d+$/.test(rawAmount)) amount = Number(rawAmount);
      else errors.push('금액이 0 이상의 정수가 아님');
    }

    const rawStatus = cell(fixed.status);
    let status = (statuses[0]?.id ?? 'REQUESTED') as ContractStatus;
    if (rawStatus) {
      const id = mapping.values[statusHeader]?.[rawStatus] ?? null;
      if (id && statuses.some((option) => option.id === id)) status = id as ContractStatus;
      else errors.push('상태 값을 고르지 못함');
    }

    const date = (column: number, label: string) => {
      const raw = cell(column);
      if (!raw) return null;
      const value = normalizeDate(raw, thisYear);
      if (isCalendarDate(value)) return value;
      errors.push(`${label} 날짜 아님`);
      return null;
    };
    const periodStartDate = date(fixed.periodStartDate, '기간 시작일');
    const periodEndDate = date(fixed.periodEndDate, '기간 종료일');
    if (periodStartDate && periodEndDate && periodEndDate < periodStartDate) {
      errors.push('기간 종료일이 시작일보다 앞');
    }

    const memo = [
      cell(fixed.memo),
      ...appended.flatMap(({ header, index: column }) => {
        const value = cell(column);
        return value ? [memoLine(header, value)] : [];
      }),
    ]
      .filter(Boolean)
      .join('\n');

    const customFields: CustomFields = {};
    for (const { header, index: column, property } of propertyColumns) {
      const raw = cell(column);
      if (!raw) continue;
      const read = propertyValue(property, raw, mapping.values[header], thisYear);
      if ('error' in read) errors.push(read.error);
      else customFields[property.id] = read.value;
    }

    const contact = splitNameTitle(cell(links.contact));
    return {
      index,
      link: {
        companyName: cell(links.company),
        contactName: contact.name,
        title: contact.title,
        email: cell(links.email).toLowerCase(),
      },
      row: {
        recruitmentTitle: name,
        paymentAmount: amount,
        status,
        periodStartDate,
        periodEndDate,
        memo: memo || null,
        legacyId: cell(fixed.legacyId) || null,
        customFields,
      },
      errors,
    };
  });
}

/** 연결 후보인 리드·고객사 행. 목록 응답의 일부다. */
export interface LeadCandidate {
  id: number;
  kind: string;
  companyName: string;
  name?: string | null;
  email?: string | null;
}

/**
 * 연결 상태. 찾음은 회사에 행이 하나뿐이거나 이메일까지 같은 행, 제안은 같은 회사 행이 여럿인데 이메일이 맞지 않아 첫 행을
 * 고른 것, 못 찾음은 같은 회사 행이 없는 것이다.
 */
export type LinkState = 'FOUND' | 'SUGGESTED' | 'NOT_FOUND';

export interface LinkSuggestion {
  state: LinkState;
  salesLeadId: number | null;
}

const lower = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();

/**
 * 행마다 붙일 리드·고객사 행을 제안한다. 회사명은 `normalizeCompanyName` 으로 맞춘다. 같은 회사 행이 여럿이면 이메일(소문자)이
 * 같은 행, 없으면 첫 행이다. 회사명이 없으면 이메일이 같은 행을 찾는다.
 */
export function suggestLinks(
  links: readonly RevenueLinkInput[],
  leads: readonly LeadCandidate[],
): LinkSuggestion[] {
  const byCompany = new Map<string, LeadCandidate[]>();
  for (const lead of leads) {
    const key = normalizeCompanyName(lead.companyName);
    if (!key) continue;
    byCompany.set(key, [...(byCompany.get(key) ?? []), lead]);
  }
  return links.map((link) => {
    const key = normalizeCompanyName(link.companyName);
    const email = lower(link.email);
    const group = key ? (byCompany.get(key) ?? []) : leads;
    const sameEmail = email ? group.find((lead) => lower(lead.email) === email) : undefined;
    if (sameEmail) return { state: 'FOUND', salesLeadId: sameEmail.id };
    if (!key || group.length === 0) return { state: 'NOT_FOUND', salesLeadId: null };
    return group.length === 1
      ? { state: 'FOUND', salesLeadId: group[0]!.id }
      : { state: 'SUGGESTED', salesLeadId: group[0]!.id };
  });
}

/** 운영자가 행마다 고른 연결. 고르지 않은 행은 제안을 따른다. */
export type LinkChoice = { type: 'lead'; salesLeadId: number } | { type: 'new' } | { type: 'none' };

export const effectiveLink = (
  suggestion: LinkSuggestion | undefined,
  choice: LinkChoice | undefined,
): LinkChoice =>
  choice ??
  (suggestion?.salesLeadId
    ? { type: 'lead', salesLeadId: suggestion.salesLeadId }
    : { type: 'none' });

/** 서버가 받는 이메일 모양. 옛 고객 파일에는 `@` 가 빠진 값도 있어 새 고객사를 만들 때 이 모양만 싣는다. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 새로 만들 고객사 하나. 같은 회사의 행은 고객사 하나로 묶는다. 담당자는 그 회사 첫 행의 것이고, 이메일은 그 회사 행 중 처음
 * 나온 올바른 이메일이다(없으면 빈 값).
 */
export interface NewCustomer {
  key: string;
  companyName: string;
  name: string;
  title: string;
  email: string;
  rowIndexes: number[];
}

/** `새 고객사로` 를 고른 행을 회사(`normalizeCompanyName`)마다 묶는다. 회사명이 없는 행은 묶지 않는다. */
export function newCustomerGroups(
  rows: readonly ConvertedRevenueRow[],
  links: readonly LinkChoice[],
): NewCustomer[] {
  const groups = new Map<string, NewCustomer>();
  rows.forEach((row, position) => {
    if (links[position]?.type !== 'new') return;
    const key = normalizeCompanyName(row.link.companyName);
    if (!key) return;
    const email = EMAIL_PATTERN.test(row.link.email) ? row.link.email : '';
    const group = groups.get(key);
    if (group) {
      group.rowIndexes.push(row.index);
      if (!group.email) group.email = email;
      return;
    }
    groups.set(key, {
      key,
      companyName: row.link.companyName,
      name: row.link.contactName,
      title: row.link.title,
      email,
      rowIndexes: [row.index],
    });
  });
  return [...groups.values()];
}

/** 행 하나가 붙을 리드·고객사 id. 새 고객사는 만든 id 를 `created`(회사 키 → id)에서 찾는다. 없으면 `null`. */
export function linkedLeadId(
  row: ConvertedRevenueRow,
  link: LinkChoice,
  created: ReadonlyMap<string, number>,
): number | null {
  if (link.type === 'lead') return link.salesLeadId;
  if (link.type === 'new') return created.get(normalizeCompanyName(row.link.companyName)) ?? null;
  return null;
}

/**
 * 계약의 회사명. 연결한 리드·고객사 행이 있으면 그 행의 회사명(`leadCompany`), 없으면 파일의 회사명이다. 새 고객사는 파일의
 * 회사명으로 만드므로 같다. 둘 다 없으면 빈 값이고 그 행은 보내지 않는다.
 */
export function contractCompanyName(
  row: ConvertedRevenueRow,
  salesLeadId: number | null,
  leadCompany: (salesLeadId: number) => string | undefined,
): string {
  return (salesLeadId === null ? undefined : leadCompany(salesLeadId)) || row.link.companyName;
}

/**
 * 보낼 행. 값 오류가 있거나 회사명을 정할 수 없는 행(연결도 파일 회사명도 없음)은 뺀다. 연결이 없어도 회사명이 있으면 연결 없는
 * 직접 추가 계약으로 보낸다. `sourceIndexes` 는 보낸 행의 원본 순서다.
 */
export function buildImportRows(
  rows: readonly ConvertedRevenueRow[],
  links: readonly LinkChoice[],
  created: ReadonlyMap<string, number>,
  leadCompany: (salesLeadId: number) => string | undefined,
): { rows: ImportManualContractRow[]; sourceIndexes: number[] } {
  const result: ImportManualContractRow[] = [];
  const sourceIndexes: number[] = [];
  rows.forEach((row, position) => {
    if (row.errors.length > 0) return;
    const salesLeadId = linkedLeadId(row, links[position] ?? { type: 'none' }, created);
    const companyName = contractCompanyName(row, salesLeadId, leadCompany);
    if (!companyName) return;
    result.push({ ...row.row, companyName, salesLeadId });
    sourceIndexes.push(row.index);
  });
  return { rows: result, sourceIndexes };
}
