import { llmConfigFrom, type LlmConfig } from './assistant.js';
import { isAdmin } from './redash-query.js';

/**
 * 세일즈 보드 입력줄(시안 v13 ②③)의 메모를 정리하는 서버리스 함수(`POST /sales-note-api`).
 *
 * 운영자가 "통화함, 소개서 메일로 보냄. 다음주 수요일에 미팅 잡기로 함" 처럼 적으면 AI 가
 * - 컨택 기록 한 줄(날짜·정리한 내용)
 * - 다음 액션(날짜·할 일)
 * - 리드 단계 변경(예: "콜드메일 보냄" 이면 컨택, 2026-12-17 사용자)
 * 을 뽑는다. 저장은 하지 않는다 — 브라우저가 미리보기로 보여 주고 운영자가 확정하면 리드 API 로 저장한다.
 *
 * 누구의 기록인지는 브라우저가 정한다(`@` 로 고르거나 회사명으로 찾기). 이 함수에는 메모 문장, 오늘 날짜, 그 리드의 지금 다음
 * 액션, 리드 단계 이름 목록과 그 리드의 지금 단계 이름만 간다. 리드 목록이나 연락처는 보내지 않는다.
 */

const LLM_TIMEOUT_MS = 60_000;
const MAX_NOTE = 1000;

export interface SalesNoteInput {
  note: string;
  /** 한국 시간 오늘 `YYYY-MM-DD`. 상대 날짜("다음주 수요일")를 풀 때 쓴다. */
  today: string;
  current: { nextActionDate?: string; nextAction?: string };
  /** 리드 단계 이름(세일즈 옵션 `STAGE`, 순서대로). 비어 있으면 단계를 뽑지 않는다. */
  stages: string[];
  /** 그 리드의 지금 단계 이름. */
  currentStage?: string;
}

export interface SalesNoteReply {
  /** 컨택 기록. 메모가 한 일을 말하지 않으면(앞으로 할 일만) null. */
  activity: { contactedDate: string; content: string } | null;
  /** 새 다음 액션. 말하지 않았으면 null(지금 값을 둔다). */
  nextAction: { date: string | null; text: string } | null;
  /** 바꿀 리드 단계 이름(`stages` 중 하나, 지금 단계와 다름). 메모가 단계 변화를 말하지 않으면 null. */
  stage: string | null;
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
const MAX_STAGES = 30;
const short = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

export function parseSalesNoteInput(raw: unknown): SalesNoteInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const note = short(body.note, MAX_NOTE);
  const today = typeof body.today === 'string' && DATE.test(body.today) ? body.today : null;
  if (!note || !today) return null;
  const current = body.current as Record<string, unknown> | undefined;
  const nextActionDate =
    typeof current?.nextActionDate === 'string' && DATE.test(current.nextActionDate)
      ? current.nextActionDate
      : undefined;
  const stages = Array.isArray(body.stages)
    ? body.stages.slice(0, MAX_STAGES).flatMap((name) => short(name, 30) ?? [])
    : [];
  return {
    note,
    today,
    current: { nextActionDate, nextAction: short(current?.nextAction, 100) ?? undefined },
    stages,
    currentStage: short(body.currentStage, 30) ?? undefined,
  };
}

const SYSTEM_PROMPT = `너는 B2B 영업 메모 정리 도우미다. 영업 담당자가 한 사람(리드)과 있었던 일을 짧게 적으면, 그것을 기록·다음 액션으로 나눈다.

반드시 JSON 객체 하나로만 답한다:
{"activity": {"contactedDate": "YYYY-MM-DD", "content": "..."} 또는 null,
 "nextAction": {"date": "YYYY-MM-DD" 또는 null, "text": "..."} 또는 null,
 "stage": "단계 이름" 또는 null,
 "reason": "한국어 한 문장"}

규칙:
- activity: 이미 한 일(통화함, 메일 보냄, 답장 옴, 미팅함)을 한두 문장으로 정리한다. 메모의 말투를 짧은 기록체로 바꾸고 사실을 더하지 않는다. 날짜를 말하지 않으면 오늘이다. 한 일이 없으면 null.
- nextAction: 앞으로 할 일(다음주 수요일 미팅, 금요일에 다시 연락)이 있으면 날짜와 짧은 할 일로 답한다. "다음주 수요일" 같은 상대 날짜는 오늘을 기준으로 실제 날짜로 바꾼다. 날짜를 모르면 date 는 null. 할 일을 말하지 않았으면 null.
- stage: 메모가 영업 단계가 바뀐 일을 말하면 [단계 목록] 의 이름 하나를 글자 그대로 적는다. 예: 콜드메일·첫 연락을 보냈으면 컨택, 답장이 왔으면 응답, 미팅을 잡거나 제안서를 보냈으면 미팅·제안, 거절당했거나 연락이 끊겼으면 컨택 실패, 계약했으면 완료(목록에 그 이름이 있을 때만). 단계 변화를 말하지 않았거나, [지금 단계] 와 같거나, 목록에 맞는 이름이 없으면 null.
- reason: 무엇을 근거로 그렇게 나눴는지 메모의 말을 짧게 인용해 적는다.`;

function userPrompt(input: SalesNoteInput): string {
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][
    new Date(`${input.today}T00:00:00Z`).getUTCDay()
  ];
  return [
    `[오늘] ${input.today} (${weekday}요일)`,
    `[지금 다음 액션] ${[input.current.nextActionDate, input.current.nextAction].filter(Boolean).join(' ') || '없음'}`,
    `[단계 목록] ${input.stages.join(', ') || '없음'}`,
    `[지금 단계] ${input.currentStage ?? '없음'}`,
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

/** 모델 답을 믿지 않고 모양·선택지·날짜를 다시 맞춘다. 단계는 받은 목록에 있고 지금 단계와 다를 때만 둔다. */
export function sanitize(raw: unknown, input: SalesNoteInput): SalesNoteReply {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const activityRaw = body.activity as Record<string, unknown> | null | undefined;
  const content = short(activityRaw?.content, 2000);
  const contactedDate =
    typeof activityRaw?.contactedDate === 'string' && DATE.test(activityRaw.contactedDate)
      ? activityRaw.contactedDate
      : input.today;
  const nextRaw = body.nextAction as Record<string, unknown> | null | undefined;
  const nextText = short(nextRaw?.text, 100);
  const nextDate =
    typeof nextRaw?.date === 'string' && DATE.test(nextRaw.date) ? nextRaw.date : null;
  const stage =
    typeof body.stage === 'string' &&
    input.stages.includes(body.stage.trim()) &&
    body.stage.trim() !== input.currentStage
      ? body.stage.trim()
      : null;
  return {
    activity: content ? { contactedDate, content } : null,
    nextAction: nextText ? { date: nextDate, text: nextText } : null,
    stage,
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
