import { llmConfigFrom, type LlmConfig } from './assistant.js';
import { isAdmin } from './redash-query.js';

/**
 * 세일즈 보드 입력줄(시안 v13 ②③)의 메모를 정리하는 서버리스 함수(`POST /sales-note-api`).
 *
 * 운영자가 "통화함, 소개서 메일로 보냄. 다음주 수요일에 미팅 잡기로 함" 처럼 적으면 AI 가
 * - 컨택 기록 한 줄(날짜·정리한 내용)
 * - 단계 이동(필요할 때만)
 * - 다음 액션(날짜·할 일)
 * 을 뽑는다. 저장은 하지 않는다 — 브라우저가 미리보기로 보여 주고 운영자가 확정하면 리드 API 로 저장한다.
 *
 * 누구의 기록인지는 브라우저가 정한다(`@` 로 고르거나 회사명으로 찾기). 이 함수에는 메모 문장, 오늘 날짜, 그 리드의 지금 단계·
 * 다음 액션, 단계 선택지만 간다. 리드 목록이나 연락처는 보내지 않는다.
 */

const LLM_TIMEOUT_MS = 60_000;
const MAX_NOTE = 1000;
/**
 * 단계 선택지 상한. 단계는 운영자가 옵션 설정에서 늘리고 서버는 개수를 막지 않는다. 상한을 넘으면 입력줄이 AI 없이 직접
 * 정리로 떨어지므로, 실제 단계 수로는 닿지 않을 만큼 넉넉히 두고 요청 크기만 막는다(이름 30자 × 50개).
 */
const MAX_STAGES = 50;

export interface SalesNoteInput {
  note: string;
  /** 한국 시간 오늘 `YYYY-MM-DD`. 상대 날짜("다음주 수요일")를 풀 때 쓴다. */
  today: string;
  stages: { value: string; label: string }[];
  current: { stage: string; nextActionDate?: string; nextAction?: string };
}

export interface SalesNoteReply {
  /** 컨택 기록. 메모가 한 일을 말하지 않으면(앞으로 할 일만) null. */
  activity: { contactedDate: string; content: string } | null;
  /** 옮길 단계. 그대로면 null. */
  stage: string | null;
  /** 새 다음 액션. 말하지 않았으면 null(지금 값을 둔다). */
  nextAction: { date: string | null; text: string } | null;
  /** 왜 그렇게 정리했는지 한 줄. */
  reason: string;
}

export class SalesNoteFailure extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'SalesNoteFailure';
    this.status = status;
    this.code = code;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const short = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

export function parseSalesNoteInput(raw: unknown): SalesNoteInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const note = short(body.note, MAX_NOTE);
  const today = typeof body.today === 'string' && DATE.test(body.today) ? body.today : null;
  if (!note || !today || !Array.isArray(body.stages) || body.stages.length > MAX_STAGES)
    return null;
  const stages: SalesNoteInput['stages'] = [];
  for (const item of body.stages) {
    const value = short((item as Record<string, unknown>)?.value, 40);
    const label = short((item as Record<string, unknown>)?.label, 40);
    if (!value || !label) return null;
    stages.push({ value, label });
  }
  const current = body.current as Record<string, unknown> | undefined;
  const stage = short(current?.stage, 40);
  if (!stage) return null;
  const nextActionDate =
    typeof current?.nextActionDate === 'string' && DATE.test(current.nextActionDate)
      ? current.nextActionDate
      : undefined;
  return {
    note,
    today,
    stages,
    current: { stage, nextActionDate, nextAction: short(current?.nextAction, 100) ?? undefined },
  };
}

const SYSTEM_PROMPT = `너는 B2B 영업 메모 정리 도우미다. 영업 담당자가 한 사람(리드)과 있었던 일을 짧게 적으면, 그것을 기록·단계·다음 액션으로 나눈다.

반드시 JSON 객체 하나로만 답한다:
{"activity": {"contactedDate": "YYYY-MM-DD", "content": "..."} 또는 null,
 "stage": "선택지 value" 또는 null,
 "nextAction": {"date": "YYYY-MM-DD" 또는 null, "text": "..."} 또는 null,
 "reason": "한국어 한 문장"}

규칙:
- activity: 이미 한 일(통화함, 메일 보냄, 답장 옴, 미팅함)을 한두 문장으로 정리한다. 메모의 말투를 짧은 기록체로 바꾸고 사실을 더하지 않는다. 날짜를 말하지 않으면 오늘이다. 한 일이 없으면 null.
- stage: 메모로 보아 단계가 분명히 바뀌었을 때만 선택지 value 로 답한다. 지금 단계와 같거나 애매하면 null. 단계 이름은 운영자가 정하므로 선택지의 이름을 읽고 메모가 말하는 상황에 가장 맞는 것을 고른다. 맞는 이름이 없으면 null.
- nextAction: 앞으로 할 일(다음주 수요일 미팅, 금요일에 다시 연락)이 있으면 날짜와 짧은 할 일로 답한다. "다음주 수요일" 같은 상대 날짜는 오늘을 기준으로 실제 날짜로 바꾼다. 날짜를 모르면 date 는 null. 할 일을 말하지 않았으면 null.
- reason: 무엇을 근거로 그렇게 나눴는지 메모의 말을 짧게 인용해 적는다.`;

function userPrompt(input: SalesNoteInput): string {
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][
    new Date(`${input.today}T00:00:00Z`).getUTCDay()
  ];
  return [
    `[오늘] ${input.today} (${weekday}요일)`,
    `[단계 선택지] ${input.stages.map((stage) => `${stage.value}=${stage.label}`).join(', ')}`,
    `[지금 단계] ${input.current.stage}`,
    `[지금 다음 액션] ${[input.current.nextActionDate, input.current.nextAction].filter(Boolean).join(' ') || '없음'}`,
    `[메모]\n${input.note}`,
  ].join('\n');
}

function extractJson(content: string): unknown {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced?.[1] ?? content).trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no json');
  return JSON.parse(body.slice(start, end + 1));
}

/** 모델 답을 믿지 않고 모양·선택지·날짜를 다시 맞춘다. */
function sanitize(raw: unknown, input: SalesNoteInput): SalesNoteReply {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const activityRaw = body.activity as Record<string, unknown> | null | undefined;
  const content = short(activityRaw?.content, 2000);
  const contactedDate =
    typeof activityRaw?.contactedDate === 'string' && DATE.test(activityRaw.contactedDate)
      ? activityRaw.contactedDate
      : input.today;
  const stage =
    typeof body.stage === 'string' &&
    body.stage !== input.current.stage &&
    input.stages.some((item) => item.value === body.stage)
      ? body.stage
      : null;
  const nextRaw = body.nextAction as Record<string, unknown> | null | undefined;
  const nextText = short(nextRaw?.text, 100);
  const nextDate =
    typeof nextRaw?.date === 'string' && DATE.test(nextRaw.date) ? nextRaw.date : null;
  return {
    activity: content ? { contactedDate, content } : null,
    stage,
    nextAction: nextText ? { date: nextDate, text: nextText } : null,
    reason: typeof body.reason === 'string' ? body.reason.slice(0, 300) : '',
  };
}

export async function organizeSalesNote(
  config: LlmConfig,
  input: SalesNoteInput,
): Promise<SalesNoteReply> {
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
    throw new SalesNoteFailure(502, 'LLM_UNREACHABLE', 'AI 서버에 연결하지 못했습니다.');
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw new SalesNoteFailure(
      502,
      'LLM_ERROR',
      `AI 서버가 ${response.status} 로 답했습니다. ${detail}`,
    );
  }
  const body = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  try {
    return sanitize(extractJson(body.choices?.[0]?.message?.content ?? ''), input);
  } catch {
    throw new SalesNoteFailure(
      502,
      'LLM_BAD_REPLY',
      'AI 답을 읽지 못했습니다. 다시 시도해 주세요.',
    );
  }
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
    return failure(503, 'SALES_NOTE_NOT_CONFIGURED', 'AI 설정(STATS_LLM_*)이 없습니다.');
  }
  if (!(await isAdmin(request.headers.get('authorization')))) {
    return failure(401, 'UNAUTHORIZED', '어드민 로그인이 필요합니다.');
  }
  let input: SalesNoteInput | null;
  try {
    input = parseSalesNoteInput(await request.json());
  } catch {
    input = null;
  }
  if (!input) {
    return failure(400, 'INVALID_REQUEST', '보낼 수 없는 요청입니다.');
  }
  try {
    return new Response(JSON.stringify(await organizeSalesNote(config, input)), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof SalesNoteFailure) {
      return failure(error.status, error.code, error.message);
    }
    throw error;
  }
}
