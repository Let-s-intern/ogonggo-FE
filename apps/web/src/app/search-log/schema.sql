-- 검색 기록 임시 수집(Turso). 위에서부터 한 번 실행한다. 저장은 `./route.ts` 가 한다.
-- 시각은 모두 UTC ISO 문자열(`2026-12-08T01:23:45.678Z`)이다.

-- 검색 1회당 1행. `sort`, `result_count`, `latency_ms` 는 목록이 그려진 뒤 결과 요청으로 채운다.
CREATE TABLE IF NOT EXISTS search (
  search_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  session_id TEXT,
  anon_id TEXT NOT NULL,
  user_id INTEGER,
  user_role TEXT,
  scope TEXT NOT NULL,
  "trigger" TEXT NOT NULL,
  q_raw TEXT NOT NULL,
  q_normalized TEXT NOT NULL,
  q_length INTEGER NOT NULL,
  token_count INTEGER NOT NULL,
  script TEXT,
  filters TEXT,
  entry TEXT,
  sort TEXT,
  result_count INTEGER,
  latency_ms INTEGER,
  page_path TEXT,
  referrer_path TEXT,
  device TEXT,
  viewport_width INTEGER
);

CREATE INDEX IF NOT EXISTS search_created_at ON search (created_at);
CREATE INDEX IF NOT EXISTS search_session ON search (session_id, created_at);
CREATE INDEX IF NOT EXISTS search_user_id ON search (user_id);
CREATE INDEX IF NOT EXISTS search_q_normalized ON search (q_normalized);

-- 클릭 1회당 1행. 자동완성 항목(`suggest_item`)은 검색 없이 저장하므로 `search` 에 짝이 없을 수 있다.
CREATE TABLE IF NOT EXISTS search_click (
  click_id INTEGER PRIMARY KEY,
  search_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  target_type TEXT NOT NULL,
  target_id TEXT,
  position INTEGER,
  page INTEGER,
  ms_since_search INTEGER
);

CREATE INDEX IF NOT EXISTS search_click_search_id ON search_click (search_id, created_at);

-- 회원당 1행. 다시 검색하면 `first_seen_at` 을 빼고 모두 최신 값으로 덮는다.
CREATE TABLE IF NOT EXISTS search_user (
  user_id INTEGER PRIMARY KEY,
  role TEXT,
  status TEXT,
  joined_at TEXT,
  first_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- 일반 회원
  name TEXT,
  nickname TEXT,
  email TEXT,
  auth_provider TEXT,
  university TEXT,
  major TEXT,
  grade TEXT,
  wish_field TEXT,
  wish_job TEXT,
  wish_industry TEXT,
  wish_employment_type TEXT,
  wish_company TEXT,
  -- 기업 회원
  organization_name TEXT,
  company_type TEXT,
  employee_count_range TEXT,
  industry TEXT,
  manager_duty TEXT
);

-- 검색 1회당 1행. 회원 정보, 클릭 요약, 결과 0건 여부, 같은 세션의 다음 검색을 붙인다.
-- `is_zero_result` 는 결과가 아직 오지 않았으면 NULL 이다.
DROP VIEW IF EXISTS search_overview;
CREATE VIEW search_overview AS
WITH ordered_click AS (
  SELECT
    search_id,
    target_type,
    target_id,
    position,
    ms_since_search,
    ROW_NUMBER() OVER (PARTITION BY search_id ORDER BY created_at, click_id) AS click_order
  FROM search_click
),
click_summary AS (
  SELECT
    search_id,
    COUNT(*) AS click_count,
    MAX(CASE WHEN click_order = 1 THEN position END) AS first_click_position,
    MAX(CASE WHEN click_order = 1 THEN ms_since_search END) AS first_click_ms,
    GROUP_CONCAT(target_type || ':' || COALESCE(target_id, ''), ',') AS clicked_targets
  FROM (SELECT * FROM ordered_click ORDER BY search_id, click_order)
  GROUP BY search_id
),
with_next AS (
  SELECT
    search.*,
    LEAD(q_raw) OVER next_in_session AS next_q_raw,
    LEAD(created_at) OVER next_in_session AS next_created_at
  FROM search
  WHERE session_id IS NOT NULL
  WINDOW next_in_session AS (PARTITION BY session_id ORDER BY created_at, search_id)
  UNION ALL
  SELECT search.*, NULL, NULL FROM search WHERE session_id IS NULL
)
SELECT
  s.search_id,
  s.created_at,
  s.session_id,
  s.anon_id,
  s.user_id,
  s.user_role,
  s.scope,
  s."trigger",
  s.q_raw,
  s.q_normalized,
  s.q_length,
  s.token_count,
  s.script,
  s.filters,
  s.entry,
  s.sort,
  s.result_count,
  s.latency_ms,
  CASE WHEN s.result_count IS NULL THEN NULL WHEN s.result_count = 0 THEN 1 ELSE 0 END
    AS is_zero_result,
  s.page_path,
  s.referrer_path,
  s.device,
  s.viewport_width,
  COALESCE(c.click_count, 0) AS click_count,
  c.first_click_position,
  c.first_click_ms,
  c.clicked_targets,
  s.next_q_raw,
  ROUND((julianday(s.next_created_at) - julianday(s.created_at)) * 86400, 1)
    AS seconds_to_next_search,
  u.status AS user_status,
  u.joined_at AS user_joined_at,
  u.name AS user_name,
  u.nickname AS user_nickname,
  u.email AS user_email,
  u.auth_provider AS user_auth_provider,
  u.university AS user_university,
  u.major AS user_major,
  u.grade AS user_grade,
  u.wish_field AS user_wish_field,
  u.wish_job AS user_wish_job,
  u.wish_industry AS user_wish_industry,
  u.wish_employment_type AS user_wish_employment_type,
  u.wish_company AS user_wish_company,
  u.organization_name AS user_organization_name,
  u.company_type AS user_company_type,
  u.employee_count_range AS user_employee_count_range,
  u.industry AS user_industry,
  u.manager_duty AS user_manager_duty
FROM with_next AS s
LEFT JOIN click_summary AS c ON c.search_id = s.search_id
LEFT JOIN search_user AS u ON u.user_id = s.user_id;
