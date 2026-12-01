import { getAccessToken } from './accessToken';

/**
 * 리드 CSV 열 매핑을 AI 에 묻는 클라이언트(`POST /csv-mapping-api`). dev 에서는 `vite.config.ts` 미들웨어가, 배포본에서는
 * `vercel.json` rewrite 로 `api/csv-mapping.ts` 가 받는다. 모델 키는 그쪽만 갖는다.
 *
 * 보내는 것은 헤더와 선택지 칸의 고유값, 지금 매핑, 운영자 문장뿐이다. 행 데이터는 보내지 않는다.
 */

const PATH = '/csv-mapping-api';

export interface CsvMappingRequest {
  headers: string[];
  targets: { key: string; required?: boolean; options?: { value: string; label: string }[] }[];
  enumValues: Record<string, string[]>;
  current?: {
    columns: Record<string, string | null>;
    values: Record<string, Record<string, string | null>>;
  };
  instruction?: string;
}

export interface CsvMappingReply {
  columns: Record<string, string | null>;
  values: Record<string, Record<string, string | null>>;
  note: string;
}

export class CsvMappingError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CsvMappingError';
    this.status = status;
  }
}

export async function requestCsvMapping(
  body: CsvMappingRequest,
  signal?: AbortSignal,
): Promise<CsvMappingReply> {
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
        : `AI 매핑을 받지 못했습니다(${response.status}).`;
    throw new CsvMappingError(response.status, message);
  }
  return parsed as CsvMappingReply;
}
