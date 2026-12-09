/**
 * 운영자가 올린 CSV 를 읽는 순수 함수들. 리드 가져오기(`pages/sales-lead-list`)와 매출 가져오기(`pages/sales-revenue`)가 함께
 * 쓴다. 읽은 뒤 칸을 다듬는 일은 `csvCleanup.ts` 에 있다.
 */

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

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
