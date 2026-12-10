import { llmConfigFrom, type LlmConfig } from './assistant.js';
import { isAdmin } from './redash-query.js';

/**
 * 리드 CSV 가져오기의 열 매핑을 AI 에 묻는 서버리스 함수(`POST /csv-mapping-api`).
 *
 * 백엔드 CSV 가져오기(LC-3686)는 정해진 양식만 받는다. 운영자가 가진 아무 CSV 를 그 양식으로 바꾸려면 원본 열이 양식의 어느
 * 칸인지, 선택지 칸(첫 연락 수단·카테고리 등)의 값이 어느 선택지인지 정해야 한다. 그 매핑만 AI 가 정하고, 실제 행 변환은 브라우저가 한다.
 *
 * **보내는 것은 첫 줄(헤더)과 선택지 칸에 놓인 열의 고유값뿐이다.** 이름·연락처·메모 같은 행 데이터는 받지도 보내지도 않는다
 * (2026-12-01 사용자). 선택지 칸 값은 `미팅`·`콜드메일` 같은 분류 값이다.
 *
 * 두 가지로 부른다.
 * - 처음 매핑: `instruction` 없이. 브라우저가 헤더 이름으로 짝지은 초안(`current`)을 보고 빈 칸을 채우고 틀린 짝을 고친다.
 * - 채팅 수정: `current`(지금 매핑)와 `instruction`(운영자 문장)을 함께. 문장대로 고친 매핑을 돌려준다.
 *
 * 답은 브라우저가 다시 검증한다(없는 열·칸·선택지는 버린다). 모델 키는 AI 비서와 같은 `STATS_LLM_*` 를 쓴다.
 */

const LLM_TIMEOUT_MS = 60_000;
const MAX_HEADERS = 60;
const MAX_TEXT = 100;
const MAX_VALUES_PER_FIELD = 50;
const MAX_INSTRUCTION = 500;

export interface CsvMappingTarget {
  /** 양식 열 이름. 매핑 값으로 그대로 쓴다. */
  key: string;
  required?: boolean;
  /** 선택지 칸이면 고를 수 있는 값(세일즈 옵션 이름이나 enum 이름)과 라벨. 화면이 보낸 그대로 쓴다. */
  options?: { value: string; label: string }[];
}

export interface CsvMapping {
  /** 원본 헤더 → 양식 열 이름. 가져오지 않으면 null. */
  columns: Record<string, string | null>;
  /** 양식 선택지 칸 → (원본 값 → 선택지 value). 모르면 null. */
  values: Record<string, Record<string, string | null>>;
}

export interface CsvMappingInput {
  headers: string[];
  targets: CsvMappingTarget[];
  /** 선택지 칸에 놓인 원본 열의 고유값. 키는 양식 열 이름이다. */
  enumValues: Record<string, string[]>;
  current?: CsvMapping;
  instruction?: string;
}

export interface CsvMappingReply extends CsvMapping {
  /** 무엇을 했는지 한두 문장. 화면에 그대로 보인다. */
  note: string;
}

export class CsvMappingFailure extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CsvMappingFailure';
    this.status = status;
    this.code = code;
  }
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.length <= MAX_TEXT ? value : null;

/** 요청 본문을 검증한다. 모양이 틀리거나 한도를 넘으면 null. */
export function parseCsvMappingInput(raw: unknown): CsvMappingInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;

  const headers = Array.isArray(body.headers) ? body.headers.map(text) : null;
  if (!headers || headers.length === 0 || headers.length > MAX_HEADERS || headers.includes(null)) {
    return null;
  }

  if (!Array.isArray(body.targets) || body.targets.length === 0 || body.targets.length > 30) {
    return null;
  }
  const targets: CsvMappingTarget[] = [];
  for (const item of body.targets) {
    if (!item || typeof item !== 'object') return null;
    const target = item as Record<string, unknown>;
    const key = text(target.key);
    if (!key) return null;
    let options: CsvMappingTarget['options'];
    if (target.options !== undefined) {
      if (!Array.isArray(target.options) || target.options.length > 30) return null;
      options = [];
      for (const option of target.options) {
        const value = text((option as Record<string, unknown>)?.value);
        const label = text((option as Record<string, unknown>)?.label);
        if (!value || !label) return null;
        options.push({ value, label });
      }
    }
    targets.push({ key, required: target.required === true, options });
  }

  const enumValues: Record<string, string[]> = {};
  if (body.enumValues && typeof body.enumValues === 'object') {
    for (const [key, list] of Object.entries(body.enumValues as Record<string, unknown>)) {
      if (!Array.isArray(list) || list.length > MAX_VALUES_PER_FIELD) return null;
      const values = list.map(text);
      if (values.includes(null)) return null;
      enumValues[key] = values as string[];
    }
  }

  const instruction =
    typeof body.instruction === 'string' ? body.instruction.trim().slice(0, MAX_INSTRUCTION) : '';
  const current = body.current === undefined ? undefined : parseMapping(body.current);

  return {
    headers: headers as string[],
    targets,
    enumValues,
    current: current ?? undefined,
    instruction: instruction || undefined,
  };
}

/** 매핑 모양만 본다. 칸·선택지가 맞는지는 `sanitize` 가 본다. */
function parseMapping(raw: unknown): CsvMapping | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const columns: CsvMapping['columns'] = {};
  if (body.columns && typeof body.columns === 'object') {
    for (const [header, field] of Object.entries(body.columns as Record<string, unknown>)) {
      columns[header] = typeof field === 'string' ? field : null;
    }
  }
  const values: CsvMapping['values'] = {};
  if (body.values && typeof body.values === 'object') {
    for (const [field, map] of Object.entries(body.values as Record<string, unknown>)) {
      if (!map || typeof map !== 'object') continue;
      values[field] = {};
      for (const [rawValue, option] of Object.entries(map as Record<string, unknown>)) {
        values[field][rawValue] = typeof option === 'string' ? option : null;
      }
    }
  }
  return { columns, values };
}

/** 모델 답에서 없는 헤더·칸·선택지를 버리고, 한 칸에 두 열이 오면 앞의 것만 남긴다. */
function sanitize(raw: CsvMapping, input: CsvMappingInput): CsvMapping {
  const targetKeys = new Set(input.targets.map((target) => target.key));
  const used = new Set<string>();
  const columns: CsvMapping['columns'] = {};
  for (const header of input.headers) {
    const field = raw.columns[header];
    if (field && targetKeys.has(field) && !used.has(field)) {
      columns[header] = field;
      used.add(field);
    } else {
      columns[header] = null;
    }
  }
  const values: CsvMapping['values'] = {};
  for (const target of input.targets) {
    if (!target.options) continue;
    const allowed = new Set(target.options.map((option) => option.value));
    const seen = input.enumValues[target.key] ?? [];
    const map: Record<string, string | null> = {};
    for (const rawValue of seen) {
      const option = raw.values[target.key]?.[rawValue];
      map[rawValue] = option && allowed.has(option) ? option : null;
    }
    values[target.key] = map;
  }
  return { columns, values };
}

const SYSTEM_PROMPT = `너는 CSV 열 매핑 도우미다. 운영자가 올린 CSV 의 헤더(첫 줄)를 영업 리드 양식의 칸에 짝짓는다.

규칙:
- 반드시 JSON 객체 하나로만 답한다. 다른 글을 붙이지 않는다.
- 모양: {"columns": {"원본 헤더": "양식 칸" 또는 null}, "values": {"양식 칸": {"원본 값": "선택지 value" 또는 null}}, "note": "한국어 한두 문장"}
- columns 에는 받은 원본 헤더를 모두 키로 넣는다. 맞는 칸이 없으면 null 이다.
- 양식 칸 하나에는 원본 열 하나만 짝짓는다. 가장 잘 맞는 열을 고른다.
- values 는 선택지가 있는 칸만, 받은 원본 값을 모두 키로 넣는다. 선택지 value 를 글자 그대로 답하고 모르면 null 이다.
- 이메일 주소 열은 "이메일" 칸, 전화번호 열은 "전화" 칸이다. 링크드인 주소·카카오톡 아이디처럼 그 밖의 연락처 값 열은 "추가 연락처" 칸이다.
- "연락 채널"처럼 그 연락처가 무엇인지(링크드인·카카오톡 같은 연락 방법의 종류)만 적은 열은 "추가 연락수단" 칸이다.
- "출처"·"유입 경로" 열은 "첫 연락 수단" 칸이다. 처음 연락한 경로(콜드 메일 등)를 적는 칸이다.
- 운영자 요청이 있으면 지금 매핑에서 그 부분만 바꾸고 나머지는 그대로 둔다. note 에 무엇을 바꿨는지 적는다.
- 요청이 매핑과 상관없으면 매핑을 그대로 두고 note 에 그렇게 적는다.`;

function userPrompt(input: CsvMappingInput): string {
  const targets = input.targets
    .map((target) => {
      const options = target.options
        ? ` (선택지: ${target.options.map((option) => `${option.value}=${option.label}`).join(', ')})`
        : '';
      return `- ${target.key}${target.required ? ' [필수]' : ''}${options}`;
    })
    .join('\n');
  const parts = [
    `[양식 칸]\n${targets}`,
    `[원본 헤더]\n${JSON.stringify(input.headers)}`,
    `[선택지 칸에 놓인 원본 값]\n${JSON.stringify(input.enumValues)}`,
  ];
  if (input.current) parts.push(`[지금 매핑]\n${JSON.stringify(input.current)}`);
  parts.push(
    input.instruction
      ? `[운영자 요청]\n${input.instruction}`
      : '[요청]\n[지금 매핑]은 헤더 이름만 보고 짝지은 초안이다. 헤더 뜻을 보고 빈 칸을 채우고 틀린 짝은 고쳐 매핑을 완성하라.',
  );
  return parts.join('\n\n');
}

/** 모델이 코드 블록으로 감싸 답해도 JSON 을 꺼낸다. */
function extractJson(content: string): unknown {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced?.[1] ?? content).trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no json');
  return JSON.parse(body.slice(start, end + 1));
}

export async function mapCsvColumns(
  config: LlmConfig,
  input: CsvMappingInput,
): Promise<CsvMappingReply> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt(input) },
        ],
      }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
  } catch {
    throw new CsvMappingFailure(502, 'LLM_UNREACHABLE', 'AI 서버에 연결하지 못했습니다.');
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw new CsvMappingFailure(
      502,
      'LLM_ERROR',
      `AI 서버가 ${response.status} 로 답했습니다. ${detail}`,
    );
  }
  const body = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  const content = body.choices?.[0]?.message?.content ?? '';

  let parsed: unknown;
  try {
    parsed = extractJson(content);
  } catch {
    throw new CsvMappingFailure(
      502,
      'LLM_BAD_REPLY',
      'AI 답을 읽지 못했습니다. 다시 시도해 주세요.',
    );
  }
  const mapping = parseMapping(parsed);
  if (!mapping) {
    throw new CsvMappingFailure(
      502,
      'LLM_BAD_REPLY',
      'AI 답을 읽지 못했습니다. 다시 시도해 주세요.',
    );
  }
  const note = (parsed as { note?: unknown }).note;
  return {
    ...sanitize(mapping, input),
    note: typeof note === 'string' ? note.slice(0, 300) : '',
  };
}

function failure(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ status, code, message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  const config = llmConfigFrom(process.env);
  if (!config) {
    return failure(503, 'CSV_MAPPING_NOT_CONFIGURED', 'AI 설정(STATS_LLM_*)이 없습니다.');
  }
  if (!(await isAdmin(request.headers.get('authorization')))) {
    return failure(401, 'UNAUTHORIZED', '어드민 로그인이 필요합니다.');
  }

  let input: CsvMappingInput | null;
  try {
    input = parseCsvMappingInput(await request.json());
  } catch {
    input = null;
  }
  if (!input) {
    return failure(400, 'INVALID_REQUEST', '보낼 수 없는 요청입니다.');
  }

  try {
    return new Response(JSON.stringify(await mapCsvColumns(config, input)), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof CsvMappingFailure) {
      return failure(error.status, error.code, error.message);
    }
    throw error;
  }
}
