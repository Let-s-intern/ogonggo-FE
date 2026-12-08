import { type Client, type InStatement, createClient } from '@libsql/client/web';
import { readVisitorId } from '@/shared/analytics/contentEventQueue';
import {
  type ParsedSearchLog,
  SEARCH_LOG_MAX_BYTES,
  type SearchUserRow,
  parseSearchLogBody,
} from '@/shared/search-log/searchLogBody';

/**
 * 검색 기록 임시 수집(`.claude/tasks/todo/prd-search-log.md`). 브라우저가 `sendBeacon` 으로 보낸 검색, 결과, 클릭을
 * Turso 에 저장만 한다. 조회는 Turso 대시보드나 CLI 로 하므로 GET 은 두지 않는다. 테이블은 `./schema.sql` 이다.
 *
 * `OGONGGO_FE_WEB_TURSO_DATABASE_URL`, `OGONGGO_FE_WEB_TURSO_AUTH_TOKEN` 이 없으면 아무것도 하지 않고 204 를 준다.
 * 로컬과 프리뷰는 DB 없이 돈다. 두 이름은 Vercel Storage 연결이 프로젝트 이름을 접두사로 붙여 넣은 것이다.
 * 본문이 틀리면 400, 저장이 실패하면 500 이지만 브라우저는 응답을 보지 않는다.
 *
 * Turso 는 HTTP 클라이언트(`@libsql/client/web`)로 부른다. 로컬 확인용 `file:` 주소는 그 클라이언트가 받지 않아
 * 그때만 Node 클라이언트(`@libsql/client`)를 불러 SQLite 파일에 쓴다. 토큰은 필요 없다.
 *
 * `/api/**` 는 백엔드로 넘어가는 rewrite 가 있어(`next.config.ts`) 이 경로는 그 밖에 둔다.
 */

let clientPromise: Promise<Client> | null = null;

function connect(): Promise<Client> | null {
  const url = process.env.OGONGGO_FE_WEB_TURSO_DATABASE_URL;
  const authToken = process.env.OGONGGO_FE_WEB_TURSO_AUTH_TOKEN;
  if (!url) return null;
  if (url.startsWith('file:')) {
    clientPromise ??= import('@libsql/client').then((libsql) => libsql.createClient({ url }));
    return clientPromise;
  }
  if (!authToken) return null;
  clientPromise ??= Promise.resolve(createClient({ url, authToken }));
  return clientPromise;
}

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

const USER_COLUMNS = [
  'role',
  'status',
  'joined_at',
  'name',
  'nickname',
  'email',
  'auth_provider',
  'university',
  'major',
  'grade',
  'wish_field',
  'wish_job',
  'wish_industry',
  'wish_employment_type',
  'wish_company',
  'organization_name',
  'company_type',
  'employee_count_range',
  'industry',
  'manager_duty',
] as const satisfies readonly Exclude<keyof SearchUserRow, 'user_id'>[];

/** 다시 검색하면 `first_seen_at` 을 빼고 모두 최신 값으로 덮는다. */
const UPSERT_USER = `INSERT INTO search_user (user_id, ${USER_COLUMNS.join(', ')}, last_seen_at)
VALUES (?, ${USER_COLUMNS.map(() => '?').join(', ')}, ${NOW})
ON CONFLICT (user_id) DO UPDATE SET
${[...USER_COLUMNS, 'last_seen_at'].map((column) => `${column} = excluded.${column}`).join(',\n')}`;

function statements(log: ParsedSearchLog, anonId: string): InStatement[] {
  switch (log.type) {
    case 'search': {
      const { search, user } = log;
      const insert: InStatement = {
        sql: `INSERT INTO search (search_id, session_id, anon_id, user_id, user_role, scope, "trigger",
q_raw, q_normalized, q_length, token_count, script, filters, entry, page_path, referrer_path, device, viewport_width)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          search.search_id,
          search.session_id,
          anonId,
          search.user_id,
          search.user_role,
          search.scope,
          search.trigger,
          search.q_raw,
          search.q_normalized,
          search.q_length,
          search.token_count,
          search.script,
          search.filters,
          search.entry,
          search.page_path,
          search.referrer_path,
          search.device,
          search.viewport_width,
        ],
      };
      if (!user) return [insert];
      return [
        insert,
        { sql: UPSERT_USER, args: [user.user_id, ...USER_COLUMNS.map((column) => user[column])] },
      ];
    }
    case 'result': {
      const { result } = log;
      return [
        {
          sql: 'UPDATE search SET result_count = ?, latency_ms = ?, sort = ? WHERE search_id = ?',
          args: [result.result_count, result.latency_ms, result.sort, result.search_id],
        },
      ];
    }
    case 'click': {
      const { click } = log;
      return [
        {
          sql: `INSERT INTO search_click (search_id, target_type, target_id, position, page, ms_since_search)
VALUES (?, ?, ?, ?, ?, ?)`,
          args: [
            click.search_id,
            click.target_type,
            click.target_id,
            click.position,
            click.page,
            click.ms_since_search,
          ],
        },
      ];
    }
  }
}

export async function POST(request: Request) {
  const client = connect();
  if (!client) return new Response(null, { status: 204 });

  if (Number(request.headers.get('content-length') ?? 0) > SEARCH_LOG_MAX_BYTES) {
    return new Response(null, { status: 400 });
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > SEARCH_LOG_MAX_BYTES) {
    return new Response(null, { status: 400 });
  }
  let log: ParsedSearchLog | null;
  try {
    log = parseSearchLogBody(JSON.parse(raw));
  } catch {
    log = null;
  }
  if (!log) return new Response(null, { status: 400 });

  const anonId = readVisitorId(request.headers.get('cookie') ?? '') ?? 'unknown';
  try {
    await (await client).batch(statements(log, anonId), 'write');
  } catch (error) {
    // 저장 실패로 검색이 멈추지 않는다. 원인은 함수 로그로 본다.
    console.error('search-log 저장 실패', error);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
