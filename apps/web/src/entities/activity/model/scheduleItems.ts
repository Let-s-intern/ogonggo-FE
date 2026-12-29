/** 일정 섹션의 한 칸. 날짜를 읽은 줄은 `date`·`label` 로, 나머지는 원문 HTML 그대로 둔다. */
export type ScheduleItem = { date: string; label: string } | { html: string };

const DATE =
  '(?<!\\d)(?:(?:20)?\\d{2}\\s*[.년/-]\\s*)?(\\d{1,2})\\s*[.월/]\\s*(\\d{1,2})(?!\\d)\\s*[.일]?\\s*(?:\\(\\s*[월화수목금토일](?:요일)?\\s*\\))?';
const TIME =
  '(?:\\s*,?\\s*((?:오전|오후)?\\s*\\d{1,2}(?::\\d{2}|\\s*시(?:\\s*\\d{1,2}\\s*분)?)|자정|정오))?';
const PERIOD = new RegExp(`${DATE}${TIME}(?:\\s*부터)?(?:\\s*[~∼～–-]\\s*${DATE}${TIME})?`);
const HAS_DATE = new RegExp(DATE);
const MAX_LABEL_LENGTH = 20;
const MAX_NOTE_LENGTH = 40;

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|[\u00a0\u200b\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** `- 발표: 2027년 1월 5일(화), 개별 연락` → `1/5`, `발표 (개별 연락)`. 날짜가 여럿이거나 이름이 없으면 `null`. */
function readLine(html: string, heading?: string): { date: string; label: string } | null {
  const text = textOf(html);
  const match = text.match(PERIOD);
  if (!match || match.index === undefined || /<a\b/i.test(html)) {
    return null;
  }
  const [whole, startMonth, startDay, startTime, endMonth, endDay, endTime] = match;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + whole.length);
  const label =
    before
      .replace(/^[^\p{L}\p{N}]+/u, '')
      .replace(/^(?:\d{1,2}|[가-하])\s*[.)]\s*/, '')
      .replace(/[^\p{L}\p{N})]+$/u, '')
      .trim() || heading;
  if (
    !label ||
    label.length > MAX_LABEL_LENGTH ||
    /\d{4}|\d월/.test(label) ||
    Number(startMonth) > 12 ||
    Number(startDay) > 31 ||
    /https?:/.test(after) ||
    HAS_DATE.test(after) ||
    after.length > MAX_NOTE_LENGTH
  ) {
    return null;
  }
  const start = `${Number(startMonth)}/${Number(startDay)}`;
  const time = (endTime ?? startTime)?.trim();
  const until = after.match(/^\s*(까지)/)?.[1] ?? '';
  const openStart = Boolean(until) || /[~∼～]\s*$/.test(before);
  const note = after
    .replace(/^\s*까지/, '')
    .replace(/^[\s,./·)]+|[\s,.]+$/g, '')
    .replace(/^\((.*)\)$/, '$1')
    .trim();
  const notes = [time ? `${time}${until || (endMonth ? '까지' : '')}` : '', note].filter(Boolean);
  return {
    date: endMonth
      ? `${start} ~ ${Number(endMonth)}/${Number(endDay)}`
      : `${openStart ? '~ ' : ''}${start}`,
    label: notes.length ? `${label} (${notes.join(', ')})` : label,
  };
}

/** 맨 바깥의 문단과 목록·표로 나눈다. */
function blocksOf(html: string): string[] {
  const blocks: string[] = [];
  let rest = html;
  while (rest) {
    const name = rest.match(/^<([a-z0-9]+)/i)?.[1];
    if (!name) {
      blocks.push(rest);
      break;
    }
    let depth = 0;
    let end = rest.length;
    for (const tag of rest.matchAll(new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi'))) {
      depth += tag[1] ? -1 : 1;
      if (depth === 0) {
        end = tag.index + tag[0].length;
        break;
      }
    }
    blocks.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return blocks;
}

/** `splitBody` 의 일정 섹션을 날짜와 이름으로 읽는다. 순서는 원문 그대로다. */
export function scheduleItems(html: string): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  let heading: string | undefined;
  const keepHeading = () => {
    if (heading) {
      items.push({ html: `<p><strong>${heading}</strong></p>` });
      heading = undefined;
    }
  };
  for (const block of blocksOf(html)) {
    if (!block.startsWith('<p>')) {
      const rows = block.match(/^<[uo]l\b/i)
        ? [...block.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(([, li = '']) => readLine(li))
        : [];
      keepHeading();
      if (rows.length > 0 && rows.every((row) => row !== null)) {
        items.push(...rows);
      } else {
        items.push({ html: block });
      }
      continue;
    }
    let texts: string[] = [];
    const flush = () => {
      if (texts.length > 0) {
        items.push({ html: `<p>${texts.join('<br />')}</p>` });
        texts = [];
      }
    };
    for (const line of block.slice(3, -4).split('<br />')) {
      const title = line.match(/^<strong>([^<]+)<\/strong>$/)?.[1];
      const row = readLine(line, heading);
      if (row) {
        flush();
        // `대회 일정` 처럼 묶는 말뿐인 소제목은 줄마다 이름이 있으면 필요 없다.
        if (heading && !row.label.startsWith(heading) && !/일정|모집/.test(heading)) {
          keepHeading();
        }
        heading = undefined;
        items.push(row);
      } else if (title) {
        flush();
        keepHeading();
        heading = title;
      } else if (textOf(line)) {
        if (heading) {
          texts.push(`<strong>${heading}</strong>`);
          heading = undefined;
        }
        texts.push(line);
      }
    }
    flush();
  }
  keepHeading();
  return items;
}
