import sanitizeHtml from 'sanitize-html';
import type { Activity, ActivityKind } from '../../../entities/activity/model/types';
import { categoryCodeOf } from '../../../entities/activity/model/categories';

/**
 * 링커리어 대외활동·공모전의 목록·상세를 읽는다. 두 화면 모두 `__NEXT_DATA__` 에 Apollo 캐시가 들어 있어 마크업 대신 그것을 읽는다.
 * 대외활동은 수집 단계에서 핵심 직군(마케팅·광고, HR·총무, 기획·전략, 영업, IT·개발)에 해당하는 공고만 선별하고,
 * 화면 탭 분류(`categoryCode`)는 기존 활동 유형(서포터즈·마케터·교육 등)을 그대로 유지한다.
 * 공모전은 직군으로 거르지 않는다 — 디자인·문학·영상처럼 화면의 공모 분야가 직군과 다르게 나뉜다.
 * 담당자 이름·이메일·전화는 개인정보라 읽지 않는다.
 */
const ORIGIN = 'https://linkareer.com';

/**
 * 링커리어 관심분야 필터 ID.
 * - 8: 경영/컨설팅/마케팅
 * - 13: 과학/공학/기술/IT
 * - 15: 창업/자기계발
 * - 17: 콘텐츠
 */
export const LINKAREER_INTEREST_IDS = ['8', '13', '15', '17'] as const;

const TARGET_SOURCE_CATEGORIES = new Set([
  '마케터',
  '마케팅/PR/분석',
  '마케팅전략/기획',
  '인사',
  '총무',
  '기획/전략/경영',
  '사업기획',
  '기획/아이디어',
  '경영분석/컨설턴트',
  '전시기획',
  '영업/고객상담',
  '일반영업',
  'B2B영업',
  '영업관리',
  '무역영업/해외영업',
  '판매',
  '고객관리',
  'SW개발',
  '웹개발',
  'Android앱개발',
  'BI 엔지니어',
]);

const TARGET_SOURCE_INTERESTS = new Set(['경영/컨설팅/마케팅', '과학/공학/기술/IT']);

const TARGET_JOB_FIELD_KEYWORDS =
  /\bhr[dm]?\b|인사(?!이드)|총무|채용|노무|조직문화|리크루팅|피플팀|인재\s*육성|영업|세일즈|\bb2b\b|\bmd\b|머천다이저|무역|유통|커머스|파트너십|제휴|\bcrm\b|개발자|앱\s*개발|웹\s*개발|소프트웨어|\bit\b|\bsw\b|\bai\b|인공지능|머신러닝|딥러닝|데이터\s*분석|데이터\s*사이언스|코딩|프로그래밍|백엔드|프론트엔드|풀스택|클라우드|해커톤|엔지니어|파이썬|python|리액트|react|생성형|마케팅|마케터|광고|브랜딩|브랜드\s*(?:마케|서포터즈|크루|앰버서더|홍보)|홍보|\bpr\b|\bsns\b|퍼포먼스|그로스|바이럴|카피라이터|콘텐츠\s*(?:제작|크리에이터|마케|기획)|캠페인|\bae\b|기획|전략|컨설팅|컨설턴트|경영|\bpm\b|\bpo\b|프로덕트|서비스\s*기획|사업\s*개발|\bbd\b|비즈니스|창업|스타트업/i;

function isTargetJobFieldActivity(
  title: string,
  categories: readonly string[],
  interests: readonly string[],
  bodyText?: string,
): boolean {
  if (
    categories.some((name) => TARGET_SOURCE_CATEGORIES.has(name)) ||
    interests.some((name) => TARGET_SOURCE_INTERESTS.has(name)) ||
    TARGET_JOB_FIELD_KEYWORDS.test(title)
  ) {
    return true;
  }
  return Boolean(bodyText && TARGET_JOB_FIELD_KEYWORDS.test(bodyText));
}

export function listUrl(page: number, kind: ActivityKind = 'activity'): string {
  if (kind === 'contest') {
    return `${ORIGIN}/list/contest?page=${page}`;
  }
  const params = new URLSearchParams();
  for (const id of LINKAREER_INTEREST_IDS) {
    params.append('filterBy_interestIDs', id);
  }
  params.set('page', String(page));
  return `${ORIGIN}/list/activity?${params}`;
}

export function detailUrl(id: number): string {
  return `${ORIGIN}/activity/${id}`;
}

/** 공모전과 교육 과정(`activityTypeID`). 나머지 대외활동은 1 이다. */
const CONTEST_TYPE_ID = 3;
const EDUCATION_TYPE_ID = 6;
/** 카드 한 줄에 보일 분류 이름 수. */
const MAX_CATEGORY_NAMES = 3;
/** 링커리어 첨부파일 유형 id. 4 는 썸네일, 2 는 포스터다. */
const THUMBNAIL_FILE_TYPE_ID = '4';
const POSTER_FILE_TYPE_ID = '2';

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'div',
    'span',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'ul',
    'ol',
    'li',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'blockquote',
    'hr',
    'a',
    'img',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'title'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  allowedSchemes: ['http', 'https'],
  allowedSchemesByTag: {
    a: ['http', 'https'],
    img: ['http', 'https'],
  },
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }, true),
  },
};

type Entity = Record<string, unknown>;
type Cache = Record<string, Entity | undefined>;

function resolve(cache: Cache, value: unknown): Entity | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const entity = value as Entity;
  return typeof entity.__ref === 'string' ? cache[entity.__ref] : entity;
}

function readCache(html: string): Cache | null {
  const json = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) {
    return null;
  }
  try {
    const data = JSON.parse(json) as { props?: { pageProps?: { __APOLLO_STATE__?: Cache } } };
    return data.props?.pageProps?.__APOLLO_STATE__ ?? null;
  } catch {
    return null;
  }
}

/** 목록 본문의 글 번호. 광고 칸의 글은 다른 질의라 섞이지 않는다. */
export function parseList(html: string): number[] {
  const root = readCache(html)?.ROOT_QUERY ?? {};
  const list = Object.entries(root).find(([key]) => key.startsWith('activities('))?.[1] as
    | { nodes?: { __ref?: string }[] }
    | undefined;
  return (list?.nodes ?? [])
    .map(({ __ref }) => Number(__ref?.replace('Activity:', '')))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() || undefined : undefined;
}

/** 참조 목록의 `name` 들. */
function names(cache: Cache, value: unknown): string[] {
  return (Array.isArray(value) ? value : []).flatMap((item: Entity) => {
    const entity = resolve(cache, item);
    return text(entity?.name) ?? [];
  });
}

function joined(values: string[]): string | undefined {
  return values.join(', ') || undefined;
}

/** 밀리초를 한국 날짜(`YYYY-MM-DD`)로. */
function kstDate(value: unknown): string | undefined {
  return typeof value === 'number' && value > 0
    ? new Date(value + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
    : undefined;
}

/** 그대로 `href`·`src` 가 되는 값이라 `http(s)` 주소만 받는다. 이메일 접수는 빠지고 화면이 원문으로 보낸다. */
function httpUrl(value: unknown): string | undefined {
  try {
    const url = new URL(text(value) ?? '');
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** 썸네일 이미지 주소. `thumbnailImage` 를 우선하고 없으면 첨부파일의 썸네일·포스터를 찾는다. */
function thumbnailUrlOf(cache: Cache, activity: Entity): string | undefined {
  const direct = httpUrl(resolve(cache, activity.thumbnailImage)?.url);
  if (direct) {
    return direct;
  }
  const files = Array.isArray(activity.files)
    ? activity.files
        .map((item) => resolve(cache, item))
        .filter((item): item is Entity => Boolean(item))
    : [];
  for (const preferredTypeId of [THUMBNAIL_FILE_TYPE_ID, POSTER_FILE_TYPE_ID]) {
    const match = files.find(
      (file) => String(resolve(cache, file.type)?.id ?? '') === preferredTypeId,
    );
    const url = httpUrl(match?.url);
    if (url) {
      return url;
    }
  }
  return undefined;
}

/** 상세 본문 HTML. 위험한 태그·속성과 인라인 스타일을 덜어내고, 글자도 이미지도 없으면 비운다. */
function detailHtmlOf(cache: Cache, activity: Entity): string | undefined {
  const raw =
    typeof activity.detailText === 'string'
      ? activity.detailText
      : resolve(cache, activity.detailText)?.text;
  if (typeof raw !== 'string' || !raw.trim()) {
    return undefined;
  }
  const cleaned = sanitizeHtml(raw, SANITIZE_OPTIONS).trim();
  const hasImage = /<img\b/i.test(cleaned);
  const plainText = cleaned
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return hasImage || plainText ? cleaned : undefined;
}

/** `30` → `30명`. `0`·`00` 처럼 정하지 않은 값은 버린다. */
function capacityOf(value: unknown): string | undefined {
  const count = String(value ?? '').match(/^\s*([1-9]\d*)\s*명?\s*$/)?.[1];
  return count ? `${count}명` : undefined;
}

/** 총상금(만원). `0` 은 적지 않은 값이라 버린다. */
function rewardOf(value: unknown): number | undefined {
  return typeof value === 'number' && value > 0 ? value : undefined;
}

export type ParseDetailOutcome =
  | { status: 'matched'; activity: Activity }
  | { status: 'filtered' }
  | { status: 'invalid' };

/** 상세 한 쪽을 파싱하고 직군 필터를 적용한다. */
export function parseDetailOutcome(html: string, id: number): ParseDetailOutcome {
  const cache = readCache(html);
  const activity = cache?.[`Activity:${id}`];
  const title = text(activity?.title);
  const host = text(activity?.organizationName);
  if (!cache || !activity || !title || !host) {
    return { status: 'invalid' };
  }
  const categories = [...new Set(names(cache, activity.categories))];
  const interests = [...new Set(names(cache, activity.interests))];
  const detailHtml = detailHtmlOf(cache, activity);
  const bodyText = detailHtml
    ? detailHtml
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : undefined;
  const isContest = activity.activityTypeID === CONTEST_TYPE_ID;
  if (!isContest && !isTargetJobFieldActivity(title, categories, interests, bodyText)) {
    return { status: 'filtered' };
  }
  const isEducation = activity.activityTypeID === EDUCATION_TYPE_ID;
  return {
    status: 'matched',
    activity: {
      id,
      kind: isContest ? 'contest' : 'activity',
      title,
      host,
      categoryCode: isContest ? 'contest' : isEducation ? 'education' : categoryCodeOf(categories),
      category: isEducation
        ? '교육'
        : categories.slice(0, MAX_CATEGORY_NAMES).join(' · ') ||
          (isContest ? '공모전' : '대외활동'),
      target: joined(names(cache, activity.targets)),
      recruitStart: kstDate(activity.recruitStartAt),
      recruitEnd: kstDate(activity.recruitCloseAt),
      activityStart: kstDate(activity.activityStartAt),
      activityEnd: kstDate(activity.activityEndAt),
      capacity: capacityOf(activity.recruitScale),
      region: joined(names(cache, activity.regions)),
      benefits: joined(names(cache, activity.benefits)),
      reward: rewardOf(activity.tenThousandUnitOfReward),
      organizationType: text(activity.organizationType),
      applyMethod: joined(names(cache, activity.applyTypes)),
      applyUrl: httpUrl(activity.applyDetail),
      homepageUrl: httpUrl(activity.homepageURL),
      thumbnailUrl: thumbnailUrlOf(cache, activity),
      detailHtml,
      sourceUrl: detailUrl(id),
    },
  };
}

/** 상세 한 쪽. 제목이나 주최를 찾지 못하거나 대상 직군이 아니면 `null` 이다. */
export function parseDetail(html: string, id: number): Activity | null {
  const outcome = parseDetailOutcome(html, id);
  return outcome.status === 'matched' ? outcome.activity : null;
}
