/**
 * 주최사가 쓴 본문 HTML 한 덩어리를 소제목(`■ 지원 자격`, `활동 혜택`)을 보고 상세의 섹션으로 나눈다.
 * `content` 에는 활동·공모 내용만 두고, 어느 섹션인지 모르는 소제목은 `etc` 로 보낸다. 소제목 앞의 인사·소개 글은
 * 문장 몇 개만 `intro` 로 골라 낸다. 이미지는 모두 뺀다(포스터는 헤더 카드에 있다).
 * 입력은 저장할 때 허용 태그만 남긴 값(`features/activity-sync/lib/linkareer.ts`)이라 태그 짝이 맞고 글자의 `<` 는 이스케이프돼 있다.
 */
export type BodySectionId =
  | 'intro'
  | 'content'
  | 'eligibility'
  | 'schedule'
  | 'benefits'
  | 'apply'
  | 'etc';

export type BodySections = Partial<Record<BodySectionId, string>>;

const WHO = '(?:지원|참가|참여|응모|신청|모집|공모|출품|활동|접수)';

/**
 * 띄어쓰기를 뺀 소제목과 섹션. 위에서부터 먼저 맞는 것을 쓴다. `same` 은 화면의 섹션 제목과 같은 말이라 소제목을 지우는
 * 것이고, 나머지(`모집 인원`, `문의`)는 섹션 안에 소제목으로 남긴다.
 */
const HEADINGS: { id: BodySectionId; pattern: RegExp; same?: boolean }[] = [
  {
    id: 'eligibility',
    same: true,
    pattern: new RegExp(`^${WHO}(?:자격|대상)(?:및(?:조건|요건))?$`),
  },
  {
    id: 'eligibility',
    pattern: new RegExp(
      `^(?:${WHO}?(?:자격)?(?:조건|요건)|자격|대상|${WHO}(?:자격|대상)및.+|우대(?:사항|조건)|필수(?:사항|조건)|공개모집대상|(?:모집|참가|선발|지원)?(?:인원|규모)|(?:모집|선발|참가)인원및.+)$`,
    ),
  },
  { id: 'eligibility', pattern: /^이런(?:분|사람)(?:들)?(?:을|이|께|에게|이라면)?.{0,12}$/ },
  {
    id: 'schedule',
    same: true,
    pattern:
      /^(?:(?:모집|접수|공모|전체|주요|세부|진행|추진|선발)?일정|(?:모집|접수)?기간(?:및|과|·|\/)?일정)$/,
  },
  {
    id: 'schedule',
    pattern:
      /^(?:[가-힣]{0,6}(?:기간|일정|일시|날짜)(?:(?:및|과|·|\/)[가-힣]{1,8})?|(?:접수|모집|신청|지원)마감(?:일)?|마감일?|(?:[가-힣]{0,4}(?:합격자?|당첨자?|당선작?|결과|수상작?|수상자|선정자?))?발표(?:일)?|(?:활동|행사|대회|개최|공연|교육)?(?:장소|지역))$/,
  },
  {
    id: 'benefits',
    same: true,
    pattern:
      /^(?:(?:주요)?(?:\d기)?(?:활동|참여|참가|참가자|참여자|대외활동|지원|시상|수료)?(?:혜택|특전)(?:내역|내용)?|시상(?:내역|내용|안내)?)$/,
  },
  {
    id: 'benefits',
    pattern:
      /^(?:[가-힣]{0,8}(?:혜택|특전)(?:및[가-힣]{1,6})?|(?:시상|상금)(?:내역|내용|규모|계획|및.{1,8})?|총상금|보상|활동비(?:[·및]보상)?|경품|부상|당첨자선물|[가-힣]{1,8}시상(?:내역)?|활동지원|시상식|수상자상금|지원(?:내용|사항)|수상(?:내역|혜택))$/,
  },
  { id: 'apply', same: true, pattern: new RegExp(`^${WHO}(?:방법|방식|절차)$`) },
  {
    id: 'apply',
    pattern: new RegExp(
      `^(?:(?:사전|온라인)?${WHO}(?:방법|방식|절차|링크|처|서|서류|접수|양식|및.+)|(?:온라인)?접수|제출(?:방법|서류|처|형식|양식|자료|물|규격)|선발(?:방법|방식|절차)?(?:및.+)?|전형(?:방법|절차)|지원서(?:제출|접수|작성)?|(?:참가|참여|신청|접수|지원)(?:신청|안내|메일)|신청과납부|[가-힣]{0,6}문의(?:처|사항|방법|및.+)?)$`,
    ),
  },
  {
    id: 'content',
    same: true,
    pattern:
      /^(?:(?:주요|세부)?(?:활동|공모)(?:내용|주제)?|(?:모집|공모|신청|행사|대회|활동|프로그램|사업|교육)?(?:개요|요약)|(?:모집|공모|행사|활동)안내)$/,
  },
  {
    id: 'content',
    pattern:
      /^(?:(?:활동|공모|행사|모집|대회|프로그램|신청|사업|교육|참가|경연|발표|작품)(?:소개|분야|부문|주제|내용|방식)(?:및.+)?|소개|주제|내용|과제|미션|프로그램|(?:주요)?(?:활동|임무|역할|업무)(?:내용)?(?:및.+)?|[가-힣]{0,8}주요활동)$/,
  },
  {
    id: 'etc',
    pattern:
      /^(?:[가-힣]{0,12}(?:유의|주의|참고|안내|기타)사항(?:및.+)?|저작권.{0,8}|[가-힣]{0,4}심사.{0,8}|(?:참가|접수|등록)비.{0,8}|입금계좌|비용.{0,4}|(?:공동)?(?:주최|주관|후원|협찬).{0,8}|(?:공식)?홈페이지.{0,8}|(?:출품|작품)규격.{0,8}|취소.{0,8}|환불.{0,8})$/,
  },
];

/** 화면 위에 이미 있는 글 제목을 되풀이하는 소제목. 값과 함께 뺀다. */
const TITLE_LABEL = /^(?:모집|공모|행사|대회|사업|공고)\s*명$/;

const INLINE_TAGS = new Set(['span', 'strong', 'b', 'em', 'i', 'u', 's', 'a']);
/** 안을 나누지 않고 통째로 옮기는 태그. */
const ATOMIC_TAGS = new Set(['ul', 'ol', 'table', 'blockquote']);
/** 아래에 모집 정보를 항목으로 늘어놓는 소제목. 항목마다 제 섹션으로 보낸다. */
const OVERVIEW = /개요|요약|안내/;
/** 줄 맨 앞의 항목 기호. */
const BULLET = /^(?:[-–—*•·ㆍ※→▸▹▪▫◦└①-⑳]|\(?\d+\))/;
/** `대상 1팀: 500만원` 처럼 상 이름으로 시작하는 항목. */
const AWARD = /^(?:대상|최우수상|우수상|장려상|특별상|입선|\d등)/;
/** 소제목으로 볼 가장 긴 글자 수(기호 제외). */
const MAX_HEADING_LENGTH = 20;

interface Line {
  html: string;
  /** 태그를 뺀 글자. 빈 줄이면 비어 있다. */
  text: string;
  block?: boolean;
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|[\u00a0\u200b\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 문단·줄바꿈마다 한 줄로 편다. 줄을 넘어가는 굵게·링크는 줄마다 다시 연다. */
function toLines(html: string): Line[] {
  const lines: Line[] = [];
  const open: { name: string; tag: string }[] = [];
  let current = '';
  let atomicDepth = 0;
  let itemStart = false;

  const reopen = () => open.map(({ tag }) => tag).join('');
  const flush = (keepBlank: boolean, block = false) => {
    const text = plainText(current);
    if (text || keepBlank) {
      const closing = open.map(({ name }) => `</${name}>`).reverse();
      const bullet = itemStart && !block && /^[\p{L}\p{N}]/u.test(text) ? '· ' : '';
      lines.push({ html: bullet + current + closing.join(''), text: bullet + text, block });
      itemStart &&= !text;
    }
    current = reopen();
  };

  for (const token of html.match(/<[^>]+>|[^<]+/g) ?? []) {
    const name = token.match(/^<\/?([a-z0-9]+)/i)?.[1]?.toLowerCase();
    const closing = token.startsWith('</');
    if (name && ATOMIC_TAGS.has(name)) {
      if (closing) {
        current += token;
        atomicDepth -= 1;
        if (atomicDepth === 0) {
          flush(false, true);
        }
      } else {
        if (atomicDepth === 0) {
          flush(false);
        }
        atomicDepth += 1;
        current += token;
      }
    } else if (name === 'img') {
      continue;
    } else if (!name || atomicDepth > 0) {
      current += token;
    } else if (INLINE_TAGS.has(name)) {
      current += token;
      if (closing) {
        open.pop();
      } else {
        open.push({ name, tag: token });
      }
    } else {
      flush(name === 'br');
      itemStart ||= name === 'li' && !closing;
    }
  }
  flush(false);
  return lines.flatMap((line) => (line.block ? unwrap(line) : line));
}

/** 소제목이 든 목록과 칸이 하나뿐인 표는 글 전체를 감싼 틀이라 벗겨서 줄로 편다. */
function unwrap(line: Line): Line[] {
  const { html } = line;
  if (
    /<blockquote\b/i.test(html) ||
    (/<table\b/i.test(html) && html.match(/<t[dh]\b/gi)?.length === 1)
  ) {
    return toLines(
      html.replace(/<\/?(?:blockquote|table|thead|tbody|tfoot|tr|t[dh])\b[^>]*>/gi, (tag) =>
        /^<\/?t[dh]|quote/i.test(tag) ? '<div>' : '',
      ),
    );
  }
  if (!/^(?:<[^>]+>|\s)*?<[uo]l\b/i.test(html)) {
    return [line];
  }
  const single = html.match(/<li\b/gi)?.length === 1;
  const inner = (single ? html.replace(/(<\/?)li\b/gi, '$1div') : html)
    .replace(/<[uo]l\b[^>]*>/i, '')
    .replace(/<\/[uo]l>(?![\s\S]*<\/[uo]l>)/i, '');
  const items = toLines(inner);
  return items.some((item) => headingOf(item)?.rule) ? items : [line];
}

interface Heading {
  /** 앞의 기호(`■`, `[`). 없으면 빈 글자다. */
  marker: string;
  label: string;
  /** 항목 기호(`-`, `·`, `①`)로 시작하는 줄. */
  bullet: boolean;
  /** `모집 인원: 20명` 처럼 값이 같은 줄에 있다. */
  hasValue: boolean;
  rule?: (typeof HEADINGS)[number];
}

function ruleOf(key: string): Heading['rule'] {
  // `심사위원 및 심사방법` 처럼 둘을 묶은 소제목은 앞의 것을 따른다.
  return (
    HEADINGS.find(({ pattern }) => pattern.test(key)) ??
    HEADINGS.find(({ pattern }) => /및|·/.test(key) && pattern.test(key.split(/및|·/)[0] ?? ''))
  );
}

/** 소제목으로 볼 수 있는 줄이면 기호와 이름을 떼어 준다. */
function headingOf({ text, block }: Line): Heading | null {
  if (!text || block) {
    return null;
  }
  const marker = text.match(/^(?:[^\p{L}\p{N}]+|(?=\d))/u)?.[0].replace(/\s/g, '') ?? '';
  const body = text
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^(?:\d{1,2}|[가-하])\s*[.)]\s*|^\d{2}\s+/, '');
  const [, before = body, after = ''] = body.match(/^([^:：|]{1,40}?)\s*[:：|]\s*(.*)$/) ?? [];
  // `[지원 방법]` 의 닫는 괄호는 떼고 `시상 내역 (부문별)` 의 괄호는 남긴다.
  const label = before
    .replace(/[^\p{L}\p{N})]+$/u, '')
    .replace(/^([^(]*)\)$/, '$1')
    .trim();
  const name = label.replace(/\s*\(.*$/, '');
  if (!name || name.length > MAX_HEADING_LENGTH) {
    return null;
  }
  return {
    marker,
    label,
    bullet: BULLET.test(text),
    hasValue: /[\p{L}\p{N}]/u.test(after),
    // `대상(1팀)` 은 상 이름이다.
    rule: name === '대상' && label !== name ? undefined : ruleOf(name.replace(/\s/g, '')),
  };
}

/** 이어진 줄은 한 문단, 빈 줄은 문단 사이로. */
function render(lines: Line[]): string | undefined {
  const parts: string[] = [];
  let paragraph: string[] = [];
  const close = () => {
    if (paragraph.length > 0) {
      parts.push(`<p>${paragraph.join('<br />')}</p>`);
      paragraph = [];
    }
  };
  for (const line of lines) {
    if (line.block) {
      close();
      parts.push(line.html);
    } else if (!/[\p{L}\p{N}]/u.test(line.text)) {
      // 빈 줄과 `━━━` 같은 구분선.
      close();
    } else {
      paragraph.push(line.html);
    }
  }
  close();
  return parts.join('') || undefined;
}

/** 이 소제목에서 섹션이 바뀌는지. 항목 줄은 대개 앞 소제목의 내용이라 좁게 본다. */
function opensSection(
  heading: Heading,
  section: BodySectionId,
  overview: boolean,
  bulletHeadings: boolean,
  afterBlank: boolean,
) {
  const { rule, bullet, hasValue, marker, label } = heading;
  if (!rule || (label === '대상' && section === 'benefits')) {
    return false;
  }
  if (bullet) {
    return overview || (!hasValue && (rule.same || bulletHeadings || marker === '※'));
  }
  // 기호 없이 값까지 한 줄인 것(`모집 인원: 100명`)은 빈 줄 뒤에서만 새 소제목으로 본다.
  return !hasValue || Boolean(marker) || afterBlank;
}

/** 소제목 앞 글에서 고를 가장 긴 글자 수. */
const MAX_INTRO_LENGTH = 220;

/** 소제목 앞의 글에서 문장으로 끝나는 문단만 앞에서부터 고른다. 인사·제목·구호·주소 줄은 뺀다. */
function introOf(lines: Line[]): Line[] {
  const paragraphs: string[][] = [[]];
  for (const { text, block } of lines) {
    if (text && !block) {
      paragraphs.at(-1)?.push(text);
    } else {
      paragraphs.push([]);
    }
  }
  const picked: string[] = [];
  let length = 0;
  for (const paragraph of paragraphs) {
    const text = paragraph
      .filter((line) => !/^안녕하세요|https?:/.test(line))
      .join(' ')
      .trim();
    if (text.length < 15 || BULLET.test(text) || !/[.!?요다][^\p{L}\p{N}]*$/u.test(text)) {
      continue;
    }
    if (picked.length > 0 && length + text.length > MAX_INTRO_LENGTH) {
      break;
    }
    picked.push(text);
    length += text.length;
  }
  return picked.map((text) => ({ html: text, text }));
}

export function splitBody(html: string): BodySections {
  const buckets: Partial<Record<BodySectionId, Line[]>> = {};
  const push = (id: BodySectionId, ...lines: Line[]) => {
    const bucket = (buckets[id] ??= []);
    // 개요와 일정에 같은 줄을 두 번 적은 글이 있다.
    bucket.push(
      ...lines.filter(({ text }) => text.length < 10 || !bucket.some((line) => line.text === text)),
    );
  };
  const blank: Line = { html: '', text: '' };
  const subheading = (label: string): Line => ({ html: `<strong>${label}</strong>`, text: label });
  // 태그 없이 줄바꿈만 있는 글도 있다.
  const lines = toLines(
    /<(?:p|div|br|li|h\d)\b/i.test(html) ? html : html.replace(/\n/g, '<br />'),
  );
  /** 섹션을 연 소제목의 기호들. 같은 기호의 모르는 소제목이 나오면 앞 섹션이 끝난 것이다. */
  const markers = new Set<string>();
  let section: BodySectionId = 'intro';
  /** 지금 섹션을 `접수기간: 1월` 처럼 값까지 한 줄인 항목이 열었는지. 그러면 다음 항목은 그 내용이 아니다. */
  let flat = false;
  let skipNext = false;
  // 항목 줄로만 쓴 글은 전체가 모집 개요인 셈이다.
  let overview = !lines.some((line) => {
    const heading = headingOf(line);
    return heading?.rule && !heading.bullet;
  });
  let bulletHeadings = overview;

  lines.forEach((line, index) => {
    const heading = headingOf(line);
    if (skipNext && line.text) {
      skipNext = false;
      if (!heading?.rule) {
        return;
      }
    }
    if (heading && TITLE_LABEL.test(heading.label)) {
      skipNext = !heading.hasValue;
      return;
    }
    const afterBlank = !lines[index - 1]?.text;
    if (heading?.rule && opensSection(heading, section, overview, bulletHeadings, afterBlank)) {
      const { rule, label, bullet, hasValue, marker } = heading;
      section = rule.id;
      flat = hasValue;
      bulletHeadings ||= bullet && !hasValue;
      if (!bullet || marker === '※') {
        markers.add(marker);
        overview = OVERVIEW.test(label);
        push(section, blank);
      }
      if (hasValue) {
        push(section, line);
      } else if (!rule.same || label.includes('(')) {
        push(section, subheading(label));
      }
      return;
    }
    if (heading?.bullet && overview && flat && heading.hasValue && !AWARD.test(heading.label)) {
      section = 'etc';
    } else if (
      heading &&
      !heading.bullet &&
      !heading.hasValue &&
      markers.has(heading.marker) &&
      // 활동 내용 안의 기호 없는 짧은 줄은 대개 그 안의 작은 제목이다.
      (heading.marker ||
        (section !== 'content' &&
          afterBlank &&
          lines[index + 1]?.text &&
          !/[.!?요다]$/.test(line.text)))
    ) {
      section = 'etc';
      overview = OVERVIEW.test(heading.label);
      push(section, blank, subheading(heading.label));
      return;
    }
    push(section, line);
  });

  return Object.fromEntries(
    Object.entries(buckets).flatMap(([id, items]) => {
      const rendered = render(id === 'intro' ? introOf(items) : items);
      return rendered ? [[id, rendered]] : [];
    }),
  );
}

/**
 * 본문에 `모집인원: 20명` 처럼 분명하게 적힌 인원. 링커리어의 인원 칸은 `0` 으로 비워 둔 글이 많다.
 * `팀당 3명` 처럼 조건이 붙거나 서로 다른 수가 여럿이면 고르지 않는다.
 */
export function capacityFromBody(html: string): string | undefined {
  const text = toLines(html)
    .map((line) => line.text)
    .filter(Boolean)
    .join('\n');
  const counts = new Set(
    [
      ...text.matchAll(/모집\s*인원[^\p{L}\p{N}]{0,6}(?:총\s*)?([1-9]\d{0,3})\s*명(?!\s*[~-])/gu),
    ].map(([, count]) => `${count}명`),
  );
  return counts.size === 1 ? [...counts][0] : undefined;
}
