import type { Row } from '@libsql/client/web';
import type { PageInfo } from '@ogonggo/api';
import mockActivitiesData from '../model/mockActivities.json';
import { findDuplicates } from '../model/duplicates';
import {
  filterOptions,
  KIND_FILTERS,
  selectActivities,
  type ActivityFilterKey,
  type ActivityFilterOption,
  type SelectActivitiesParams,
} from '../model/select';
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
  kind: 'kind',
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
  reward: 'reward',
  organizationType: 'organization_type',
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

function findMockActivity(id: number): Activity | null {
  return MOCK_ACTIVITIES.find((item) => item.id === id) ?? null;
}

/** 모집이 끝나지 않은 전체(본문 제외). DB 가 비어 있거나 미설정(프리뷰 등)이면 목데이터로 폴백한다. */
async function loadOpenActivities(): Promise<Activity[]> {
  if (!hasActivityDb()) {
    return MOCK_ACTIVITIES;
  }
  try {
    const db = await activityDb();
    const [anyRow, rows] = await db.batch(
      [
        { sql: 'SELECT 1 AS ok FROM activity LIMIT 1', args: [] },
        {
          sql: `SELECT ${LIST_COLUMN_LIST} FROM activity WHERE duplicate_of IS NULL AND ${OPEN}`,
          args: [todayInKst()],
        },
      ],
      'read',
    );
    return anyRow?.rows.length ? (rows?.rows ?? []).map(toActivity) : MOCK_ACTIVITIES;
  } catch (error) {
    console.error('대외활동 DB 조회 실패, 목데이터로 폴백', error);
    return MOCK_ACTIVITIES;
  }
}

export interface ListActivitiesParams extends SelectActivitiesParams {
  page: number;
  size: number;
}

export interface ActivityFilterGroup {
  key: ActivityFilterKey;
  label: string;
  options: ActivityFilterOption[];
}

/** 목록 한 쪽과, `kind` 를 골랐으면 그 탭의 필터 선택지. */
export async function listActivities({ page, size, ...params }: ListActivitiesParams): Promise<{
  items: Activity[];
  pageInfo: PageInfo;
  filterGroups: ActivityFilterGroup[];
}> {
  const all = await loadOpenActivities();
  const { kind } = params;
  const selected = selectActivities(all, params, todayInKst());
  const start = (page - 1) * size;
  return {
    items: selected.slice(start, start + size),
    pageInfo: {
      pageNum: page,
      pageSize: size,
      totalElements: selected.length,
      totalPages: Math.ceil(selected.length / size),
    },
    filterGroups: kind
      ? KIND_FILTERS[kind].map(({ key, label }) => ({
          key,
          label,
          options: filterOptions(all, kind, key),
        }))
      : [],
  };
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

/** 모집 중인 글에서 같은 글을 다시 가려 표시하고 그 수를 돌려준다. 표시한 글은 목록에서 빠지고 상세 주소는 그대로 열린다. */
export async function markDuplicates(): Promise<number> {
  const db = await activityDb();
  const today = todayInKst();
  const { rows } = await db.execute({
    sql: `SELECT ${COLUMN_LIST} FROM activity WHERE ${OPEN}`,
    args: [today],
  });
  const duplicates = findDuplicates(rows.map(toActivity));
  await db.batch(
    [
      { sql: `UPDATE activity SET duplicate_of = NULL WHERE ${OPEN}`, args: [today] },
      ...[...duplicates].map(([id, original]) => ({
        sql: 'UPDATE activity SET duplicate_of = ? WHERE id = ?',
        args: [original, id],
      })),
    ],
    'write',
  );
  return duplicates.size;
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
