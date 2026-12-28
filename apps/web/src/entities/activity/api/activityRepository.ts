import type { InValue, Row } from '@libsql/client/web';
import type { PageInfo } from '@ogonggo/api';
import mockActivitiesData from '../model/mockActivities.json';
import type { Activity } from '../model/types';
import { activityDb } from './db';

const MOCK_ACTIVITIES = mockActivitiesData as Activity[];

function hasActivityDb(): boolean {
  return Boolean(
    process.env.OGONGGO_FE_WEB_TURSO_DATABASE_URL || process.env.NODE_ENV === 'development',
  );
}

/** `Activity` 의 칸과 테이블 열. 읽기와 쓰기가 이 표 하나를 쓴다. */
const COLUMNS = {
  id: 'id',
  title: 'title',
  host: 'host',
  categoryCode: 'category_code',
  category: 'category',
  target: 'target',
  recruitStart: 'recruit_start',
  recruitEnd: 'recruit_end',
  activityStart: 'activity_start',
  activityEnd: 'activity_end',
  capacity: 'capacity',
  region: 'region',
  benefits: 'benefits',
  applyMethod: 'apply_method',
  applyUrl: 'apply_url',
  homepageUrl: 'homepage_url',
  thumbnailUrl: 'thumbnail_url',
  logoUrl: 'logo_url',
  detailHtml: 'detail_html',
  sourceUrl: 'source_url',
} as const satisfies Record<keyof Activity, string>;

const FIELDS = Object.keys(COLUMNS) as (keyof Activity)[];
const COLUMN_LIST = Object.values(COLUMNS).join(', ');
const LIST_COLUMN_LIST = Object.entries(COLUMNS)
  .filter(([field]) => field !== 'detailHtml')
  .map(([, column]) => column)
  .join(', ');

function toActivity(row: Row): Activity {
  return Object.fromEntries(
    FIELDS.map((field) => {
      const value = row[COLUMNS[field]];
      return [field, value === null || value === undefined || value === '' ? undefined : value];
    }),
  ) as unknown as Activity;
}

/** 한국의 오늘(`YYYY-MM-DD`). 마감일과 글자로 비교한다. */
function todayInKst(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 모집이 끝나지 않은 것. 마감일이 없으면 상시 모집이라 남긴다. */
const OPEN = '(recruit_end IS NULL OR recruit_end >= ?)';

const ORDER_BY = {
  LATEST: 'id DESC',
  DEADLINE: 'recruit_end IS NULL, recruit_end, id DESC',
} as const;

export type ActivitySort = keyof typeof ORDER_BY;

export interface ListActivitiesParams {
  page: number;
  size: number;
  sort: ActivitySort;
  categoryCode?: string;
  keyword?: string;
}

function listMockActivities({ page, size, sort, categoryCode, keyword }: ListActivitiesParams): {
  items: Activity[];
  pageInfo: PageInfo;
} {
  const today = todayInKst();
  const needle = keyword?.toLowerCase();
  const filtered = MOCK_ACTIVITIES.filter((item) => {
    if (item.recruitEnd && item.recruitEnd < today) {
      return false;
    }
    if (categoryCode && item.categoryCode !== categoryCode) {
      return false;
    }
    if (needle && !`${item.title} ${item.host}`.toLowerCase().includes(needle)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'DEADLINE') {
      const aEnd = a.recruitEnd ?? '9999-99-99';
      const bEnd = b.recruitEnd ?? '9999-99-99';
      if (aEnd !== bEnd) {
        return aEnd.localeCompare(bEnd);
      }
    }
    return b.id - a.id;
  });

  const totalElements = sorted.length;
  const start = (page - 1) * size;
  const items = sorted
    .slice(start, start + size)
    .map(({ detailHtml: _detailHtml, ...rest }) => rest);
  return {
    items,
    pageInfo: {
      pageNum: page,
      pageSize: size,
      totalElements,
      totalPages: Math.ceil(totalElements / size),
    },
  };
}

function findMockActivity(id: number): Activity | null {
  return MOCK_ACTIVITIES.find((item) => item.id === id) ?? null;
}

/** 모집 중인 대외활동 한 쪽. DB 가 비어 있거나 미설정(프리뷰 등)이면 목데이터로 폴백한다. */
export async function listActivities(
  params: ListActivitiesParams,
): Promise<{ items: Activity[]; pageInfo: PageInfo }> {
  if (!hasActivityDb()) {
    return listMockActivities(params);
  }
  const { page, size, sort, categoryCode, keyword } = params;
  const conditions = [OPEN];
  const args: InValue[] = [todayInKst()];
  if (categoryCode) {
    conditions.push('category_code = ?');
    args.push(categoryCode);
  }
  if (keyword) {
    // `instr` 이라 검색어의 `%`·`_` 가 와일드카드로 읽히지 않는다.
    conditions.push("instr(lower(title || ' ' || host), lower(?)) > 0");
    args.push(keyword);
  }
  const where = conditions.join(' AND ');

  try {
    const db = await activityDb();
    const [anyRow, count, rows] = await db.batch(
      [
        { sql: 'SELECT 1 AS ok FROM activity LIMIT 1', args: [] },
        { sql: `SELECT count(*) AS total FROM activity WHERE ${where}`, args },
        {
          sql: `SELECT ${LIST_COLUMN_LIST} FROM activity WHERE ${where} ORDER BY ${ORDER_BY[sort]} LIMIT ? OFFSET ?`,
          args: [...args, size, (page - 1) * size],
        },
      ],
      'read',
    );
    if ((anyRow?.rows.length ?? 0) === 0) {
      return listMockActivities(params);
    }
    const totalElements = Number(count?.rows[0]?.total ?? 0);
    return {
      items: (rows?.rows ?? []).map(toActivity),
      pageInfo: {
        pageNum: page,
        pageSize: size,
        totalElements,
        totalPages: Math.ceil(totalElements / size),
      },
    };
  } catch (error) {
    console.error('대외활동 DB 조회 실패, 목데이터로 폴백', error);
    return listMockActivities(params);
  }
}

export async function findActivity(id: number): Promise<Activity | null> {
  if (!hasActivityDb()) {
    return findMockActivity(id);
  }
  try {
    const db = await activityDb();
    const { rows } = await db.execute({
      sql: `SELECT ${COLUMN_LIST} FROM activity WHERE id = ?`,
      args: [id],
    });
    if (rows[0]) {
      return toActivity(rows[0]);
    }
    const { rows: anyRow } = await db.execute('SELECT 1 AS ok FROM activity LIMIT 1');
    return anyRow.length === 0 ? findMockActivity(id) : null;
  } catch (error) {
    console.error('대외활동 단건 DB 조회 실패, 목데이터로 폴백', error);
    return findMockActivity(id);
  }
}

/** 이미 본문까지 저장한 글 번호만 골라 준다. 본문이 비어 있던 예전 행은 다시 받게 한다. */
export async function findSavedIds(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) {
    return new Set();
  }
  const db = await activityDb();
  const { rows } = await db.execute({
    sql: `SELECT id FROM activity WHERE id IN (${ids.map(() => '?').join(', ')}) AND detail_html IS NOT NULL`,
    args: ids,
  });
  return new Set(rows.map((row) => Number(row.id)));
}

/** 목록 앞쪽에서 밀렸더라도 본문·썸네일이 비어 있는 모집 중 글 번호. */
export async function findIdsMissingContent(limit = 100): Promise<number[]> {
  const db = await activityDb();
  const { rows } = await db.execute({
    sql: `SELECT id FROM activity WHERE detail_html IS NULL AND ${OPEN} ORDER BY id DESC LIMIT ?`,
    args: [todayInKst(), limit],
  });
  return rows.map((row) => Number(row.id));
}

const UPSERT_SET = Object.values(COLUMNS)
  .filter((column) => column !== 'id')
  .map((column) =>
    column === 'logo_url'
      ? 'logo_url = COALESCE(excluded.logo_url, activity.logo_url)'
      : `${column} = excluded.${column}`,
  )
  .join(', ');

export async function saveActivities(activities: Activity[]): Promise<void> {
  if (activities.length === 0) {
    return;
  }
  const db = await activityDb();
  await db.batch(
    activities.map((activity) => ({
      sql: `INSERT INTO activity (${COLUMN_LIST}) VALUES (${FIELDS.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${UPSERT_SET}`,
      args: FIELDS.map((field) =>
        field === 'detailHtml' ? (activity.detailHtml ?? '') : (activity[field] ?? null),
      ),
    })),
    'write',
  );
}

export async function findHostsWithoutLogo(): Promise<string[]> {
  const db = await activityDb();
  const { rows } = await db.execute({
    sql: `SELECT DISTINCT host FROM activity WHERE logo_url IS NULL AND ${OPEN}`,
    args: [todayInKst()],
  });
  return rows.map((row) => String(row.host));
}

export async function saveHostLogo(host: string, logoUrl: string): Promise<void> {
  const db = await activityDb();
  await db.execute({
    sql: 'UPDATE activity SET logo_url = ? WHERE host = ?',
    args: [logoUrl, host],
  });
}
