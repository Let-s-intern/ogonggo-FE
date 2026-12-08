/**
 * 검색 기록 임시 수집(`app/search-log/route.ts`)의 요청 본문 모양과 검증. 브라우저가 보낸 본문을 저장할 행으로 바꾼다.
 * 컬럼은 `app/search-log/schema.sql` 이고, 본문 키도 컬럼 이름(snake_case)을 그대로 쓴다.
 *
 * 다른 모듈을 가져오지 않는다. 단위 테스트(`pnpm --filter web test`)가 이 파일만 Node 에서 돌린다.
 */

/** 본문 최대 크기. 넘으면 400 이다. */
export const SEARCH_LOG_MAX_BYTES = 16 * 1024;

const QUERY_MAX_LENGTH = 200;
const TEXT_MAX_LENGTH = 500;

const SCOPES = ['jobs', 'bootcamps'] as const;
const TRIGGERS = ['enter', 'recent', 'company'] as const;
const TARGET_TYPES = ['job', 'bootcamp', 'company', 'suggest_item'] as const;
const DEVICES = ['mobile', 'desktop'] as const;

export type SearchScope = (typeof SCOPES)[number];
export type SearchTrigger = (typeof TRIGGERS)[number];
export type SearchClickTarget = (typeof TARGET_TYPES)[number];
export type SearchDevice = (typeof DEVICES)[number];
export type QueryScript = 'hangul' | 'latin' | 'mixed' | 'digit';

/**
 * 로그인한 회원 정보(`getMyAccount`). 휴대폰 번호, 사업자번호, 주소, 담당자 이름, 알림 이메일, 이미지와 홈페이지 주소는
 * 싣지 않는다. 기업 회원은 일반 회원 칸을, 일반 회원은 기업 회원 칸을 비운다.
 */
export interface SearchLogUser {
  user_id: number;
  role?: string | null;
  status?: string | null;
  joined_at?: string | null;
  name?: string | null;
  nickname?: string | null;
  email?: string | null;
  auth_provider?: string | null;
  university?: string | null;
  major?: string | null;
  grade?: string | null;
  wish_field?: string | null;
  wish_job?: string | null;
  wish_industry?: string | null;
  wish_employment_type?: string | null;
  wish_company?: string | null;
  organization_name?: string | null;
  company_type?: string | null;
  employee_count_range?: string | null;
  industry?: string | null;
  manager_duty?: string | null;
}

/** 검색 1회. `SearchCommand` 의 `finish()` 가 보낸다. */
export interface SearchLogSearchBody {
  type: 'search';
  search_id: string;
  session_id?: string | null;
  scope: SearchScope;
  trigger: SearchTrigger;
  /** 입력한 검색어 원문. 정규화, 글자 수, 단어 수, 문자 종류는 서버가 이것으로 정한다. */
  q: string;
  /** 칩 필터. JSON 으로 저장한다. */
  filters?: unknown;
  entry?: string | null;
  page_path?: string | null;
  referrer_path?: string | null;
  device?: SearchDevice | null;
  viewport_width?: number | null;
  user?: SearchLogUser | null;
}

/** 검색 결과. 목록이 그려진 뒤 같은 `search_id` 로 한 번 보낸다. */
export interface SearchLogResultBody {
  type: 'result';
  search_id: string;
  result_count?: number | null;
  latency_ms?: number | null;
  sort?: string | null;
}

/** 결과 클릭. 자동완성 항목(`suggest_item`)은 검색 없이 그 자리에서 만든 `search_id` 로 보낸다. */
export interface SearchLogClickBody {
  type: 'click';
  search_id: string;
  target_type: SearchClickTarget;
  target_id?: string | number | null;
  position?: number | null;
  page?: number | null;
  ms_since_search?: number | null;
}

export type SearchLogBody = SearchLogSearchBody | SearchLogResultBody | SearchLogClickBody;

/** `search` 행. `created_at` 은 DB 기본값, `sort`·`result_count`·`latency_ms` 는 결과 요청이 채운다. */
export interface SearchRow {
  search_id: string;
  session_id: string | null;
  user_id: number | null;
  user_role: string | null;
  scope: SearchScope;
  trigger: SearchTrigger;
  q_raw: string;
  q_normalized: string;
  q_length: number;
  token_count: number;
  script: QueryScript | null;
  filters: string | null;
  entry: string | null;
  page_path: string | null;
  referrer_path: string | null;
  device: SearchDevice | null;
  viewport_width: number | null;
}

export type SearchUserRow = { user_id: number } & {
  [K in Exclude<keyof SearchLogUser, 'user_id'>]-?: string | null;
};

export interface SearchResultUpdate {
  search_id: string;
  result_count: number | null;
  latency_ms: number | null;
  sort: string | null;
}

export interface SearchClickRow {
  search_id: string;
  target_type: SearchClickTarget;
  target_id: string | null;
  position: number | null;
  page: number | null;
  ms_since_search: number | null;
}

export type ParsedSearchLog =
  | { type: 'search'; search: SearchRow; user: SearchUserRow | null }
  | { type: 'result'; result: SearchResultUpdate }
  | { type: 'click'; click: SearchClickRow };

/** 앞뒤 공백을 지우고, 소문자로 바꾸고, 이어진 공백을 하나로 줄인다. */
export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** 공백으로 나눈 단어 수. 빈 검색어는 0 이다. */
export function countTokens(q: string): number {
  const normalized = normalizeQuery(q);
  return normalized === '' ? 0 : normalized.split(' ').length;
}

/**
 * 검색어의 문자 종류. 한글과 라틴 문자가 함께 있으면 `mixed`, 하나만 있으면 그 문자다(숫자가 섞여도 같다).
 * 글자 없이 숫자만 있으면 `digit` 이다. 한글, 라틴 문자, 숫자가 하나도 없으면(기호만, 한자만) `null` 이다.
 */
export function detectScript(q: string): QueryScript | null {
  const hasHangul = /\p{Script=Hangul}/u.test(q);
  const hasLatin = /\p{Script=Latin}/u.test(q);
  if (hasHangul && hasLatin) return 'mixed';
  if (hasHangul) return 'hangul';
  if (hasLatin) return 'latin';
  if (/\p{Nd}/u.test(q)) return 'digit';
  return null;
}

class InvalidBody extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 글자(코드 포인트) 단위로 자른다. 이모지 같은 서로게이트 쌍을 반으로 가르지 않는다. */
function cut(value: string, max: number): string {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('') : value;
}

/** 문자열이 아니면 `null`, 길면 자른다. */
function text(value: unknown, max = TEXT_MAX_LENGTH): string | null {
  return typeof value === 'string' ? cut(value, max) : null;
}

/** 비어 있지 않은 문자열이어야 한다. 아니면 400 이다. */
function requiredText(value: unknown): string {
  const result = text(value);
  if (result === null || result.trim() === '') throw new InvalidBody();
  return result;
}

/** 정수가 아니면 `null` 이다. */
function integer(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

/** 정해진 값 가운데 하나. 비었으면(`undefined`, `null`) 400 이다. */
function oneOf<T extends string>(values: readonly T[], value: unknown): T {
  if (typeof value !== 'string' || !(values as readonly string[]).includes(value)) {
    throw new InvalidBody();
  }
  return value as T;
}

/** 정해진 값 가운데 하나이거나 비었다. 다른 값이면 400 이다. */
function optionalOneOf<T extends string>(values: readonly T[], value: unknown): T | null {
  return value === undefined || value === null ? null : oneOf(values, value);
}

/** 회원 id 가 정수가 아니면 회원 정보 없이 저장한다. */
function parseUser(value: unknown): SearchUserRow | null {
  if (!isRecord(value)) return null;
  const userId = integer(value.user_id);
  if (userId === null) return null;
  return {
    user_id: userId,
    role: text(value.role),
    status: text(value.status),
    joined_at: text(value.joined_at),
    name: text(value.name),
    nickname: text(value.nickname),
    email: text(value.email),
    auth_provider: text(value.auth_provider),
    university: text(value.university),
    major: text(value.major),
    grade: text(value.grade),
    wish_field: text(value.wish_field),
    wish_job: text(value.wish_job),
    wish_industry: text(value.wish_industry),
    wish_employment_type: text(value.wish_employment_type),
    wish_company: text(value.wish_company),
    organization_name: text(value.organization_name),
    company_type: text(value.company_type),
    employee_count_range: text(value.employee_count_range),
    industry: text(value.industry),
    manager_duty: text(value.manager_duty),
  };
}

function parseSearch(body: Record<string, unknown>): ParsedSearchLog {
  const qRaw = text(body.q, QUERY_MAX_LENGTH);
  if (qRaw === null || qRaw.trim() === '') throw new InvalidBody();
  const qNormalized = normalizeQuery(qRaw);
  const user = parseUser(body.user);
  return {
    type: 'search',
    search: {
      search_id: requiredText(body.search_id),
      session_id: text(body.session_id),
      user_id: user?.user_id ?? null,
      user_role: user?.role ?? null,
      scope: oneOf(SCOPES, body.scope),
      trigger: oneOf(TRIGGERS, body.trigger),
      q_raw: qRaw,
      q_normalized: qNormalized,
      q_length: Array.from(qNormalized).length,
      token_count: countTokens(qNormalized),
      script: detectScript(qNormalized),
      // 전체 본문이 16KB 안이라 필터 JSON 은 자르지 않는다. 자르면 JSON 이 깨진다.
      filters:
        body.filters === undefined || body.filters === null ? null : JSON.stringify(body.filters),
      entry: text(body.entry),
      page_path: text(body.page_path),
      referrer_path: text(body.referrer_path),
      device: optionalOneOf(DEVICES, body.device),
      viewport_width: integer(body.viewport_width),
    },
    user,
  };
}

function parseResult(body: Record<string, unknown>): ParsedSearchLog {
  return {
    type: 'result',
    result: {
      search_id: requiredText(body.search_id),
      result_count: integer(body.result_count),
      latency_ms: integer(body.latency_ms),
      sort: text(body.sort),
    },
  };
}

function parseClick(body: Record<string, unknown>): ParsedSearchLog {
  const targetId = body.target_id;
  return {
    type: 'click',
    click: {
      search_id: requiredText(body.search_id),
      target_type: oneOf(TARGET_TYPES, body.target_type),
      target_id: integer(targetId)?.toString() ?? text(targetId),
      position: integer(body.position),
      page: integer(body.page),
      ms_since_search: integer(body.ms_since_search),
    },
  };
}

/**
 * JSON 으로 읽은 본문을 저장할 행으로 바꾼다. 형식이 틀리면 `null`(400)이다.
 * 문자열은 자르고(검색어 200자, 그 외 500자), 정수가 아닌 숫자는 `null` 로 둔다.
 */
export function parseSearchLogBody(value: unknown): ParsedSearchLog | null {
  if (!isRecord(value)) return null;
  try {
    switch (value.type) {
      case 'search':
        return parseSearch(value);
      case 'result':
        return parseResult(value);
      case 'click':
        return parseClick(value);
      default:
        return null;
    }
  } catch (error) {
    if (error instanceof InvalidBody) return null;
    throw error;
  }
}
