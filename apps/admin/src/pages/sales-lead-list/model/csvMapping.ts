import {
  CSV_TEMPLATE_FIELDS,
  csvEnumChoices,
  csvFieldByKey,
  isChoiceField,
  type CsvChoice,
  type CsvOptionKind,
} from '@/entities/sales-lead/model/csvTemplate';
import { cleanCell, normalizePhone, splitNameTitle } from './csvCleanup';

/**
 * 운영자가 가진 아무 CSV 를 백엔드 리드 양식으로 바꾸는 순수 함수들. 읽기 → 매핑 → 변환이다.
 *
 * 매핑은 두 겹이다.
 * - 열 매핑: 원본 헤더 → 양식 열(없으면 가져오지 않음). 한 양식 열에는 원본 열 하나만. 양식에 칸이 없는 열은
 *   `메모 끝에 덧붙이기`(`MEMO_APPEND`)로 둘 수 있고, 이것만은 여러 열이 같이 고른다.
 * - 값 매핑: 선택지 칸의 원본 값 → 선택지 값. 단계·첫 연락 수단·추가 연락수단·카테고리는 세일즈 옵션 이름, 구분은 enum
 *   이름이다.
 *   선택지 값이나 라벨과 이미 같은 값(대소문자·공백 무시)은 매핑이 없어도 된다.
 *
 * 변환한 CSV 의 값 검증은 그대로 백엔드가 한다(한 행이라도 틀리면 전부 거절, 행별 오류).
 *
 * 변환할 때 셀을 정리한다(`csvCleanup.ts`): 빈 JSON 값(`[]` 등)은 비우고, 이력 JSON 배열은 `날짜 내용` 줄로, 이메일은 소문자로,
 * 전화는 하이픈 꼴로 맞추고, 이름 칸 끝의 직함은 직함 칸으로 뗀다(직함 칸이 빈 행만).
 */

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

export interface CsvMapping {
  columns: Record<string, string | null>;
  values: Record<string, Record<string, string | null>>;
}

/** 양식 열 이름 → 그 칸의 선택지. 선택지 칸만 키가 있다. */
export type CsvChoices = Record<string, CsvChoice[]>;

/**
 * 선택지 칸마다 선택지를 만든다. enum 칸은 enum 카탈로그에서, 옵션 칸은 넘겨받은 옵션 목록(서버 순서)에서 온다. 옵션 칸의
 * 값과 라벨은 둘 다 옵션 이름이다 — 서버가 이름으로 옵션을 찾는다. 목록을 아직 못 받은 종류는 빈 선택지다.
 */
export function csvChoices(
  optionsByKind: Partial<Record<CsvOptionKind, readonly { name: string }[]>>,
): CsvChoices {
  const choices: CsvChoices = {};
  for (const field of CSV_TEMPLATE_FIELDS) {
    if (field.optionKind) {
      choices[field.key] = (optionsByKind[field.optionKind] ?? []).map((option) => ({
        value: option.name,
        label: option.name,
      }));
    } else {
      const enumChoices = csvEnumChoices(field);
      if (enumChoices) choices[field.key] = enumChoices;
    }
  }
  return choices;
}

/** 백엔드 한도(행 2,000·파일 1MB). 넘으면 보내기 전에 막는다. */
export const MAX_ROWS = 2000;
export const MAX_BYTES = 1024 * 1024;

/**
 * 파일 글자를 읽는다. UTF-8(BOM 포함)이 아니면 엑셀 기본 저장(MS949=EUC-KR)으로 읽는다 — 백엔드가 받는 두 인코딩과 같다.
 */
export function decodeCsv(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(buffer);
  }
}

/** RFC 4180 CSV. 큰따옴표 안 쉼표·줄바꿈·`""` 를 다룬다. 끝의 빈 줄은 버린다. */
export function parseCsv(textValue: string): ParsedCsv {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < textValue.length; index += 1) {
    const char = textValue[index];
    if (quoted) {
      if (char === '"') {
        if (textValue[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && textValue[index + 1] === '\n') index += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  const nonEmpty = records.filter((row) => row.some((cell) => cell.trim() !== ''));
  const [headerRow = [], ...rows] = nonEmpty;
  return { headers: uniqueHeaders(headerRow.map((header) => header.trim())), rows };
}

/** 같은 헤더가 둘이면 매핑 키가 겹친다. 뒤의 것에 ` (2)` 를 붙인다. 빈 헤더는 `열 N` 이다. */
function uniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((header, index) => {
    const base = header || `열 ${index + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

const normalize = (value: string) => value.toLowerCase().replace(/[\s_\-./()·]/g, '');

/**
 * 헤더 이름만 보고 짝짓는다(AI 없이). 양식 열 이름과 같거나 별칭과 같으면 짝, 아니면 별칭이 헤더에 들어 있으면 짝이다.
 * AI 를 쓸 수 없을 때의 기본값이고, AI 매핑도 이것에서 출발해 고친다.
 */
export function guessColumns(headers: string[]): CsvMapping['columns'] {
  const columns: CsvMapping['columns'] = {};
  const used = new Set<string>();
  /**
   * 포함 매칭은 점수로 고른다. 이름이 헤더 끝에 오면 크게 더한다 — `담당자 이메일` 은 `담당자`(이름)도 `이메일`(연락처)도
   * 들어 있지만 말의 중심은 끝 단어다. 그다음은 긴 이름이 이긴다.
   */
  const pick = (header: string, exact: boolean) => {
    const key = normalize(header);
    let best: { field: (typeof CSV_TEMPLATE_FIELDS)[number]; score: number } | null = null;
    for (const field of CSV_TEMPLATE_FIELDS) {
      if (used.has(field.key)) continue;
      for (const name of [field.key, ...field.aliases].map(normalize)) {
        if (exact ? name !== key : name.length < 2 || !key.includes(name)) continue;
        const score = name.length + (key.endsWith(name) ? 100 : 0);
        if (!best || score > best.score) best = { field, score };
      }
    }
    return best?.field;
  };
  for (const header of headers) columns[header] = null;
  // 정확히 같은 이름을 먼저 짝짓는다. 그래야 `이메일` 이 `메일` 포함 매칭으로 다른 칸을 먼저 가져가지 않는다.
  for (const exact of [true, false]) {
    for (const header of headers) {
      if (columns[header]) continue;
      const field = pick(header, exact);
      if (field) {
        columns[header] = field.key;
        used.add(field.key);
      }
    }
  }
  return columns;
}

/**
 * 원본 값이 그 칸 선택지의 값이나 라벨과 같으면(대소문자·공백·구두점 무시) 그 선택지 값. 칸에 예전 값 표(`legacyValues`)가
 * 있으면 그 이름으로도 찾는다(카테고리의 `EDUCATION_PLATFORM` → `교육 플랫폼`). 없으면 null 이라 운영자나 AI 가 골라야
 * 한다. 지금 없는 옵션 이름(예: 예전 첫 단계 `발굴`)이나 예전 enum 이름(`CONTACTED`)도 null 이다.
 */
function directOption(choices: CsvChoices, fieldKey: string, rawValue: string): string | null {
  const legacy = csvFieldByKey(fieldKey)?.legacyValues?.[rawValue.trim().toUpperCase()];
  const key = normalize(legacy ?? rawValue);
  return (
    choices[fieldKey]?.find(
      (choice) => normalize(choice.value) === key || normalize(choice.label) === key,
    )?.value ?? null
  );
}

/** 선택지 칸에 놓인 원본 열의 고유값(빈 값 제외, 최대 50개). AI 에 보내는 유일한 행 데이터다. */
export function enumValuesOf(parsed: ParsedCsv, columns: CsvMapping['columns']) {
  const result: Record<string, string[]> = {};
  parsed.headers.forEach((header, index) => {
    const fieldKey = columns[header];
    const field = fieldKey ? csvFieldByKey(fieldKey) : undefined;
    if (!field || !isChoiceField(field)) return;
    const values = new Set<string>();
    for (const row of parsed.rows) {
      const value = cleanCell(row[index] ?? '');
      if (value) values.add(value);
      if (values.size >= 50) break;
    }
    result[field.key] = [...values];
  });
  return result;
}

/**
 * 값 매핑을 지금 열 매핑에 맞춘다. 원본 값마다 이미 고른 것이 있으면 두고, 없으면 선택지 값·라벨과 같은지 본다.
 * 열 매핑이 바뀌면 값 목록도 바뀌므로 매핑을 고칠 때마다 부른다.
 */
export function syncValues(
  parsed: ParsedCsv,
  mapping: CsvMapping,
  choices: CsvChoices,
): CsvMapping['values'] {
  const values: CsvMapping['values'] = {};
  for (const [fieldKey, rawValues] of Object.entries(enumValuesOf(parsed, mapping.columns))) {
    values[fieldKey] = {};
    for (const rawValue of rawValues) {
      values[fieldKey][rawValue] =
        mapping.values[fieldKey]?.[rawValue] ?? directOption(choices, fieldKey, rawValue);
    }
  }
  return values;
}

/**
 * 날짜를 백엔드가 받는 `YYYY-MM-DD` 로 바꾼다. `2026.11.14`·`2026/11/14`·`2026. 11. 14.`·`2026-11-14 10:00`·`20261114`,
 * 해 없는 `11/14`·`11.14`(올해)를 받는다. 모르는 모양은 그대로 두어 백엔드가 그 행을 오류로 알려 주게 한다.
 */
export function normalizeDate(rawValue: string, thisYear: number): string {
  const value = rawValue.trim();
  if (!value) return '';
  const pad = (part: string) => part.padStart(2, '0');
  let match = value.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (match) return `${match[1]}-${pad(match[2]!)}-${pad(match[3]!)}`;
  match = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = value.match(/^(\d{1,2})\s*[./월]\s*(\d{1,2})\s*일?$/);
  if (match) return `${thisYear}-${pad(match[1]!)}-${pad(match[2]!)}`;
  return value;
}

/** 리드·고객사 구분. 가져오기 화면의 `가져올 구분` 값이다. */
export type ImportKind = 'LEAD' | 'CUSTOMER';

/** 구분 칸. 늘 보낸다 — 원본에 없거나 빈 칸은 `가져올 구분` 으로 채운다. */
const KIND_FIELD = '구분';

const NAME_FIELD = '이름';
const TITLE_FIELD = '직함';
const MEMO_FIELD = '메모';

/**
 * 열 매핑의 특별한 값. 양식에 칸이 없는 열(예: 옛 파일의 세금계산서 이메일)을 메모 끝에 `원본 열 이름: 값` 한 줄로 붙인다.
 * 양식 열 이름과 겹치지 않는 글자다.
 */
export const MEMO_APPEND = '+메모';
export const MEMO_APPEND_LABEL = '메모 끝에 덧붙이기';

/**
 * 양식 열 순서대로, 매핑된 열과 구분 열을 둔다. 양식에 없는 열이 있으면 백엔드가 거절하므로 매핑 안 된 원본 열은 버린다.
 * 구분 열은 원본에 없어도 둔다. 서버는 빈 구분을 리드로 넣으므로 고객사로 가져오려면 값이 실려야 한다. 이름 열이 있으면
 * 직함 열도 둔다 — 이름 칸에서 뗀 직함이 갈 곳이다.
 */
export function mappedFields(mapping: CsvMapping): string[] {
  const used = new Set(Object.values(mapping.columns).filter(Boolean));
  used.add(KIND_FIELD);
  if (used.has(NAME_FIELD)) used.add(TITLE_FIELD);
  if (used.has(MEMO_APPEND)) used.add(MEMO_FIELD);
  return CSV_TEMPLATE_FIELDS.map((field) => field.key).filter((key) => used.has(key));
}

/**
 * 매핑대로 바꾼 행(양식 열 순서). 미리보기와 업로드가 같은 결과를 쓴다. 고객사로 가져오면 빈 구분 칸에 `고객사` 를 넣고,
 * 원본에 적힌 구분 값은 그대로 둔다(고객사로 가져와도 `리드` 라고 적힌 행은 리드다). 리드로 가져오면 빈 칸을 비워 둔다 —
 * 새 행은 서버가 리드로 넣고, `파일 값으로 덮어쓰기` 에서는 비운 칸이라 이미 있는 고객사를 리드로 되돌리지 않는다.
 */
export function convertRows(
  parsed: ParsedCsv,
  mapping: CsvMapping,
  thisYear: number,
  choices: CsvChoices,
  defaultKind: ImportKind,
): string[][] {
  const defaultKindLabel =
    choices[KIND_FIELD]?.find((choice) => choice.value === defaultKind)?.label ?? defaultKind;
  const fields = mappedFields(mapping);
  const sourceIndex = new Map<string, number>();
  parsed.headers.forEach((header, index) => {
    const fieldKey = mapping.columns[header];
    if (fieldKey) sourceIndex.set(fieldKey, index);
  });
  const nameIndex = fields.indexOf(NAME_FIELD);
  const titleIndex = fields.indexOf(TITLE_FIELD);
  const memoIndex = fields.indexOf(MEMO_FIELD);
  const appended = parsed.headers
    .map((header, index) => ({ header, index }))
    .filter(({ header }) => mapping.columns[header] === MEMO_APPEND);
  const cells = (row: string[]) =>
    fields.map((fieldKey) => {
      const raw = cleanCell(row[sourceIndex.get(fieldKey) ?? -1] ?? '');
      const field = csvFieldByKey(fieldKey);
      if (!raw)
        return fieldKey === KIND_FIELD && defaultKind === 'CUSTOMER' ? defaultKindLabel : '';
      if (field?.date) return normalizeDate(raw, thisYear);
      if (fieldKey === '이메일') return raw.toLowerCase();
      if (fieldKey === '전화') return normalizePhone(raw);
      if (field && isChoiceField(field)) {
        /*
         * 라벨로 보낸다. 옵션 칸은 라벨이 곧 옵션 이름이라 서버가 받는 유일한 값이고, enum 칸은 서버가 라벨도 받으며
         * 미리보기에서 읽기 쉽다. 못 정한 값은 원본 그대로 보내 서버가 그 행을 오류로 알려 주게 한다.
         */
        const option = mapping.values[fieldKey]?.[raw] ?? directOption(choices, fieldKey, raw);
        return option
          ? (choices[fieldKey]?.find((item) => item.value === option)?.label ?? option)
          : raw;
      }
      return raw;
    });
  return parsed.rows.map((row) => {
    const converted = cells(row);
    // 직함 칸이 빈 행만 이름 끝의 직함을 뗀다. 직함 칸에 이미 값이 있으면 이름을 건드리지 않는다.
    if (nameIndex >= 0 && titleIndex >= 0 && !converted[titleIndex]) {
      const { name, title } = splitNameTitle(converted[nameIndex] ?? '');
      converted[nameIndex] = name;
      converted[titleIndex] = title;
    }
    if (memoIndex >= 0 && appended.length > 0) {
      const lines = appended
        .map(({ header, index }) => ({ header, value: cleanCell(row[index] ?? '') }))
        .filter(({ value }) => value)
        .map(({ header, value }) => `${header}: ${value}`);
      converted[memoIndex] = [converted[memoIndex], ...lines].filter(Boolean).join('\n');
    }
    return converted;
  });
}

const quote = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** 백엔드에 올릴 양식 CSV 파일(UTF-8 BOM). */
export function toTemplateFile(
  parsed: ParsedCsv,
  mapping: CsvMapping,
  thisYear: number,
  choices: CsvChoices,
  defaultKind: ImportKind,
): File {
  const lines = [
    mappedFields(mapping),
    ...convertRows(parsed, mapping, thisYear, choices, defaultKind),
  ].map((row) => row.map(quote).join(','));
  return new File([`﻿${lines.join('\r\n')}\r\n`], 'sales-leads.csv', { type: 'text/csv' });
}

/** 매핑했지만 선택지를 못 정한 원본 값 수. 0 이 아니면 그 행들은 백엔드에서 오류가 난다. */
export function unresolvedValueCount(mapping: CsvMapping): number {
  return Object.values(mapping.values)
    .flatMap((map) => Object.values(map))
    .filter((value) => value === null).length;
}

/**
 * 바꾼 행의 구분. 바꾼 행은 구분 칸이 늘 차 있다(`convertRows`). 그래도 칸이 없거나 비면 리드(서버 기본값)이고, 리드·고객사가
 * 아닌 값은 null(서버가 행 오류로 알린다).
 */
export function rowKinds(
  fields: string[],
  rows: string[][],
  choices: CsvChoices,
): (ImportKind | null)[] {
  const index = fields.indexOf(KIND_FIELD);
  const kindChoices = choices[KIND_FIELD] ?? [];
  return rows.map((row) => {
    const value = index < 0 ? '' : (row[index] ?? '');
    if (!value) return 'LEAD';
    const choice = kindChoices.find((item) => item.label === value || item.value === value);
    return choice?.value === 'LEAD' || choice?.value === 'CUSTOMER' ? choice.value : null;
  });
}

/** 바꾼 행 하나에서 서버가 거절할 것을 미리 찾은 결과. `index` 는 읽은 행 순서(빈 줄을 뺀 0부터)다. */
export interface CsvRowError {
  index: number;
  reasons: string[];
}

const SERVER_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 서버가 그 행을 오류로 거절할 것을 화면에서 먼저 찾는다. 서버는 한 행이라도 틀리면 파일 전체를 거절하므로, 이 행들을 빼고
 * 보낼 수 있게 하려는 것이다. 보는 것: 빈 회사명, 선택지에 없는 값(못 정한 값·모르는 구분), 날짜로 못 바꾼 값.
 * 길이 같은 나머지 규칙은 서버가 그대로 알려 준다.
 */
export function rowErrors(fields: string[], rows: string[][], choices: CsvChoices): CsvRowError[] {
  const errors: CsvRowError[] = [];
  rows.forEach((row, index) => {
    const reasons: string[] = [];
    fields.forEach((fieldKey, cellIndex) => {
      const value = row[cellIndex] ?? '';
      const field = csvFieldByKey(fieldKey);
      if (field?.required && !value) reasons.push(`${fieldKey} 비어 있음`);
      if (!value || !field) return;
      if (isChoiceField(field) && !choices[fieldKey]?.some((choice) => choice.label === value)) {
        reasons.push(`${fieldKey} 값을 고르지 못함`);
      }
      if (field.date && !SERVER_DATE.test(value)) reasons.push(`${fieldKey} 날짜 아님`);
    });
    if (reasons.length > 0) errors.push({ index, reasons });
  });
  return errors;
}
