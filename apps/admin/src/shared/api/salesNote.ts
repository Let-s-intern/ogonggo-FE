import { getAccessToken } from './accessToken';

/**
 * 세일즈 보드 메모 정리 AI 클라이언트(`POST /sales-note-api`). dev 는 `vite.config.ts` 미들웨어, 배포본은 `vercel.json`
 * rewrite 로 `api/sales-note.ts` 가 받는다. 보내는 것은 메모 문장, 오늘 날짜, 그 리드의 지금 다음 액션, 리드 단계 이름 목록과 그
 * 리드의 지금 단계 이름뿐이다.
 */

const PATH = '/sales-note-api';

export interface SalesNoteRequest {
  note: string;
  today: string;
  current: { nextActionDate?: string; nextAction?: string };
  stages: string[];
  currentStage?: string;
}

export interface SalesNoteReply {
  activity: { contactedDate: string; content: string } | null;
  nextAction: { date: string | null; text: string } | null;
  /** 바꿀 리드 단계 이름. 없으면 null. */
  stage: string | null;
  reason: string;
}

export class SalesNoteError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'SalesNoteError';
    this.status = status;
  }
}

export async function requestSalesNote(
  body: SalesNoteRequest,
  signal?: AbortSignal,
): Promise<SalesNoteReply> {
  const token = getAccessToken();
  const response = await fetch(PATH, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });
  const parsed: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      parsed &&
      typeof parsed === 'object' &&
      'message' in parsed &&
      typeof parsed.message === 'string'
        ? parsed.message
        : `AI 정리를 받지 못했습니다(${response.status}).`;
    throw new SalesNoteError(response.status, message);
  }
  return parsed as SalesNoteReply;
}
