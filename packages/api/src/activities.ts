import type { PageInfo } from './generated/user/models';
import { httpClient } from './lib/http-client';

/**
 * 대외활동·공모전 API 의 타입, 라벨, 호출. 백엔드 배포 전이라 `docs/activities-api-spec.md` 2·5·7·8장을 손으로 옮겼다.
 * 배포되면 생성 타입과 enum 카탈로그(`enumOptions`)로 바꾼다.
 */

/**
 * 백엔드의 대외활동 API(기업 등록, 광고)를 쓰는 화면을 켜는 기능 플래그 key. 꺼져 있거나 행이 없으면 비즈니스 메뉴·바로가기·
 * 광고 신청의 홍보 유형에서 빠지고, 웹 목록은 광고를 부르지 않는다. 웹 메뉴의 `activities` 와 따로다. 웹 목록은 백엔드
 * 없이도 열 수 있다.
 */
export const ACTIVITY_API_FLAG = 'activity_posts';

export type ActivityType = 'ACTIVITY' | 'CONTEST';
export type ActivityApplicationMethod = 'EXTERNAL_PAGE' | 'EMAIL';

/** 목록 항목(2장). */
export interface ActivitySummaryResponse {
  id: number;
  type: ActivityType;
  title: string;
  companyName: string;
  fields: string[];
  targets: string[];
  regions: string[];
  benefits: string[];
  recruitmentStartAt?: string | null;
  /** 없으면 상시 모집이다. */
  recruitmentEndAt?: string | null;
  activityStartDate?: string | null;
  activityEndDate?: string | null;
  /** 총상금(원). 공모전에만 있다. */
  prizeAmount?: number | null;
  representativeImageUrl?: string | null;
  logoUrl?: string | null;
}

/** 기업의 내 글 목록 항목(5장). */
export interface CompanyActivitySummaryResponse extends ActivitySummaryResponse {
  closedAt?: string | null;
  publicationStatus: 'DRAFT' | 'PUBLISHED' | 'HIDDEN';
  reviewStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

interface ActivityDetailFields {
  capacity?: number | null;
  organizationType?: string | null;
  applicationMethod: ActivityApplicationMethod;
  applicationUrl?: string | null;
  managerEmail?: string | null;
  homepageUrl?: string | null;
  /** 본문 HTML. */
  content: string;
}

export type CompanyActivityDetailResponse = CompanyActivitySummaryResponse & ActivityDetailFields;

/** 등록과 수정이 같은 본문을 받는다. */
export type CompanyActivityRequest = Omit<ActivitySummaryResponse, 'id'> & ActivityDetailFields;

export interface ActivityOption {
  value: string;
  label: string;
}

const toOptions = (labels: Record<string, string>): ActivityOption[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  ACTIVITY: '대외활동',
  CONTEST: '공모전',
};

export const ACTIVITY_FIELD_OPTIONS: Record<ActivityType, ActivityOption[]> = {
  ACTIVITY: toOptions({
    SUPPORTERS: '서포터즈',
    PRESS: '기자단',
    MARKETER: '마케터',
    MENTORING: '멘토링',
    LECTURE: '강연',
    PANEL: '체험단',
    VOLUNTEER_DOMESTIC: '봉사단-국내',
    VOLUNTEER_OVERSEAS: '봉사단-해외',
    OVERSEAS_TOUR_PAID: '해외탐방-유료',
    EDUCATION: '교육',
    ACTIVITY_ETC: '기타',
  }),
  CONTEST: toOptions({
    PLANNING_IDEA: '기획/아이디어',
    ADVERTISING_MARKETING: '광고/마케팅',
    PHOTO_VIDEO: '사진/영상/UCC',
    DESIGN_ART: '디자인/순수미술/공예',
    CHARACTER_GAME: '캐릭터/만화/게임',
    LITERATURE: '문학/시나리오',
    NAMING_SLOGAN: '네이밍/슬로건',
    ARTS_FASHION: '예체능/패션',
    EXHIBITION: '전시/페스티벌',
    ARCHITECTURE: '건축/건설/인테리어',
    SCIENCE: '과학/공학',
    ACADEMIC: '학술',
    BUSINESS_STARTUP: '창업',
    OVERSEAS: '해외',
    CONTEST_ETC: '기타',
  }),
};

export const ACTIVITY_BENEFIT_OPTIONS: Record<ActivityType, ActivityOption[]> = {
  ACTIVITY: toOptions({
    ACTIVITY_ALLOWANCE: '활동비',
    CERTIFICATE: '수료증 및 인증서',
    GIFT: '사은품 지급',
    VOLUNTEER_HOURS: '봉사활동시간',
    EXPERT_MENTORING: '전문가/임직원 멘토링',
    PRACTICAL_TRAINING: '실무 교육',
    EVENT_PARTICIPATION: '행사 참여',
    INTERNSHIP: '인턴쉽 기회',
    TRANSPORTATION: '교통비',
    HIRING_ADVANTAGE: '입사시 혜택',
  }),
  CONTEST: toOptions({
    AWARD: '상장 수여',
    OVERSEAS_TRAINING: '해외연수',
    EXHIBITION_CHANCE: '전시기회',
    COMMERCIALIZATION: '실제상용화',
    EMPLOYMENT: '인턴/정규직채용',
    CONTEST_BENEFIT_ETC: '기타',
  }),
};

export const ACTIVITY_TARGET_OPTIONS = toOptions({
  NO_LIMIT: '대상 제한 없음',
  UNIVERSITY_STUDENT: '대학생',
  GENERAL: '직장인/일반인',
  TEENAGER: '청소년',
});

export const ACTIVITY_ORGANIZATION_OPTIONS = toOptions({
  LARGE: '대기업',
  MID_SIZED: '중견기업',
  SMALL: '중소기업',
  STARTUP: '스타트업',
  PUBLIC: '공공기관/공기업',
  NON_PROFIT: '비영리단체/협회/재단',
  STUDENT_CLUB: '동아리/학생자치단체',
  ETC: '기타',
});

export const ACTIVITY_APPLICATION_METHOD_OPTIONS = toOptions({
  EXTERNAL_PAGE: '접수페이지',
  EMAIL: '이메일',
});

/** 값들의 라벨. 모르는 값은 값 그대로 둔다. */
export const activityLabels = (options: readonly ActivityOption[], values: readonly string[]) =>
  values.map((value) => options.find((option) => option.value === value)?.label ?? value);

const MY_ACTIVITIES = '/api/v1/users/me/activities';

export async function listMyActivities(params: { page: number; size: number }) {
  const { data } = await httpClient<{
    data?: { items: CompanyActivitySummaryResponse[]; pageInfo: PageInfo };
  }>(`${MY_ACTIVITIES}?page=${params.page}&size=${params.size}`);
  return data;
}

export async function getMyActivity(id: number) {
  const { data } = await httpClient<{ data?: CompanyActivityDetailResponse }>(
    `${MY_ACTIVITIES}/${id}`,
  );
  return data;
}

export async function createMyActivity(request: CompanyActivityRequest): Promise<void> {
  await httpClient(MY_ACTIVITIES, { method: 'POST', body: JSON.stringify(request) });
}

export async function replaceMyActivity(
  id: number,
  request: CompanyActivityRequest,
): Promise<void> {
  await httpClient(`${MY_ACTIVITIES}/${id}`, { method: 'PUT', body: JSON.stringify(request) });
}

/** 접수를 마감한다. */
export async function closeMyActivity(id: number): Promise<void> {
  await httpClient(`${MY_ACTIVITIES}/${id}/close`, { method: 'POST' });
}

export async function deleteMyActivity(id: number): Promise<void> {
  await httpClient(`${MY_ACTIVITIES}/${id}`, { method: 'DELETE' });
}
