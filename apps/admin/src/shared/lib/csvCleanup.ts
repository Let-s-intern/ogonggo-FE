/**
 * 가져오기 셀 정리. 옛 세일즈 대시보드에서 내보낸 파일에서 나온 모양을 서버로 보내기 전에 다듬는 순수 함수들이다
 * (`.claude/tasks/memos/sales-csv-legacy-check.md`). 모르는 모양은 건드리지 않고 그대로 둔다.
 */

/** 빈 JSON 값과 그 비슷한 글자. 내보내기 도구가 빈 칸 대신 적는다. */
const BLANK_JSON = /^(\[\s*\]|\{\s*\}|null|undefined)$/i;

/**
 * 이력 JSON 배열(`[{"at": "...", "action": "..."}]`)을 한 줄에 하나씩 `날짜 내용` 으로 바꾼다. 날짜가 없으면 내용만,
 * 내용이 없는 항목은 버린다. 모든 항목이 `action` 글자를 가진 배열일 때만 바꾸고, 아니면 null 이다.
 */
function historyLines(value: string): string | null {
  if (!value.startsWith('[')) return null;
  let items: unknown;
  try {
    items = JSON.parse(value);
  } catch {
    return null;
  }
  if (!Array.isArray(items) || items.length === 0) return null;
  const lines: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const { at, action } = item as { at?: unknown; action?: unknown };
    if (typeof action !== 'string') return null;
    if (!action.trim()) continue;
    const date = typeof at === 'string' ? (at.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '') : '';
    lines.push(date ? `${date} ${action.trim()}` : action.trim());
  }
  return lines.join('\n');
}

/** 모든 칸에 먼저 거는 정리. 앞뒤 공백, 빈 JSON 값, 이력 JSON 배열. */
export function cleanCell(rawValue: string): string {
  const value = rawValue.trim();
  if (BLANK_JSON.test(value)) return '';
  return historyLines(value) ?? value;
}

/**
 * 전화를 하이픈 꼴로 맞춘다(`010.1234.5678`·`010 1234 5678`·`01012345678` → `010-1234-5678`). 서울(02)·지역·인터넷 전화와
 * 대표번호(8자리)를 다룬다. 괄호부터는 내선 같은 덧말로 보고 그대로 붙인다. 숫자와 구분자만이 아니거나 자릿수가 맞지 않으면
 * 그대로 둔다.
 */
export function normalizePhone(value: string): string {
  const bracket = value.indexOf('(');
  const main = (bracket < 0 ? value : value.slice(0, bracket)).trim();
  const rest = bracket < 0 ? '' : ` ${value.slice(bracket).trim()}`;
  if (!/^[\d\s.-]+$/.test(main)) return value;
  const digits = main.replace(/\D/g, '');
  const parts = digits.startsWith('02')
    ? digits.length === 9
      ? [2, 3, 4]
      : digits.length === 10
        ? [2, 4, 4]
        : null
    : digits.startsWith('0')
      ? digits.length === 10
        ? [3, 3, 4]
        : digits.length === 11
          ? [3, 4, 4]
          : null
      : digits.length === 8
        ? [4, 4]
        : null;
  if (!parts) return value;
  let start = 0;
  const groups = parts.map((size) => digits.slice(start, (start += size)));
  return `${groups.join('-')}${rest}`;
}

/** 이름 칸 끝에 띄어 붙은 직함. 이 낱말로 끝나면 떼어 직함 칸으로 보낸다. `님` 은 직함이 아니라 버린다. */
export const NAME_TITLE_WORDS = [
  '매니저',
  '사원',
  'AE',
  '컨설턴트',
  '팀장',
  '대표님',
  '대표',
  '파트장',
  '총괄이사',
  '이사',
  '책임',
  '선임',
  '주임',
  '대리',
  '과장',
  '차장',
  '부장',
  '실장',
  '담당자',
  '님',
];

/**
 * `이름 직함` 을 나눈다. 띄어 쓴 마지막 낱말이 직함 사전에 있고 앞에 두 글자 이상 이름이 남을 때만 나눈다(`김 AE` 는
 * 성만 남아 통째로 둔다). 붙여 쓴 `님`(세 글자 이상)은 뗀다. 직함만 있거나 사전에 없는 말이면 통째로 이름이다.
 */
export function splitNameTitle(value: string): { name: string; title: string } {
  const words = value.split(/\s+/).filter(Boolean);
  const last = words.at(-1);
  const name = words.slice(0, -1).join(' ');
  if (last && NAME_TITLE_WORDS.includes(last) && name.length >= 2) {
    return { name, title: last === '님' ? '' : last };
  }
  if (words.length === 1 && value.length >= 3 && value.endsWith('님')) {
    return { name: value.slice(0, -1), title: '' };
  }
  return { name: value, title: '' };
}
