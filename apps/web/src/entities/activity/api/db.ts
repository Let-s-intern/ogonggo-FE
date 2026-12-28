import { type Client, createClient } from '@libsql/client/web';

/**
 * 대외활동을 담는 Turso. 검색 기록(`app/search-log/route.ts`)과 같은 DB·환경변수를 쓴다.
 *
 * 개발 서버에 주소가 없으면 `apps/web/activities.local.db`(SQLite 파일)에 쓴다. 배포에서는 파일이 남지 않으므로
 * 주소가 없으면 오류로 알린다.
 */
const SCHEMA = `CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  host TEXT NOT NULL,
  category_code TEXT NOT NULL,
  category TEXT NOT NULL,
  target TEXT,
  recruit_start TEXT,
  recruit_end TEXT,
  activity_start TEXT,
  activity_end TEXT,
  capacity TEXT,
  region TEXT,
  benefits TEXT,
  apply_method TEXT,
  apply_url TEXT,
  homepage_url TEXT,
  thumbnail_url TEXT,
  logo_url TEXT,
  detail_html TEXT,
  source_url TEXT NOT NULL,
  collected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
)`;

const EXTRA_COLUMNS = ['thumbnail_url', 'detail_html'] as const;

async function ensureColumns(client: Client): Promise<void> {
  const { rows } = await client.execute('PRAGMA table_info(activity)');
  const existing = new Set(rows.map((row) => String(row.name)));
  for (const column of EXTRA_COLUMNS) {
    if (!existing.has(column)) {
      await client.execute(`ALTER TABLE activity ADD COLUMN ${column} TEXT`);
    }
  }
}

async function connect(): Promise<Client> {
  const url =
    process.env.OGONGGO_FE_WEB_TURSO_DATABASE_URL ||
    (process.env.NODE_ENV === 'development' ? 'file:activities.local.db' : undefined);
  if (!url) {
    throw new Error('OGONGGO_FE_WEB_TURSO_DATABASE_URL 이 없습니다.');
  }
  // `file:` 은 HTTP 클라이언트가 받지 않아 그때만 Node 클라이언트를 부른다.
  const client = url.startsWith('file:')
    ? (await import('@libsql/client')).createClient({ url })
    : createClient({ url, authToken: process.env.OGONGGO_FE_WEB_TURSO_AUTH_TOKEN });
  await client.execute(SCHEMA);
  await ensureColumns(client);
  return client;
}

let clientPromise: Promise<Client> | null = null;

export function activityDb(): Promise<Client> {
  // 연결이나 테이블 생성이 실패하면 버려서 다음 요청이 다시 시도하게 한다.
  clientPromise ??= connect().catch((error: unknown) => {
    clientPromise = null;
    throw error;
  });
  return clientPromise;
}
