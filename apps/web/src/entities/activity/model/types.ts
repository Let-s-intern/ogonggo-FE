export type ActivityKind = 'activity' | 'contest';

/** 대외활동·공모전 한 건. 링커리어의 모집 정보에서 읽은 값이고 Turso `activity` 테이블의 한 줄이다. */
export interface Activity {
  /** 링커리어의 글 번호. 큰 값이 최신이다. */
  id: number;
  kind: ActivityKind;
  title: string;
  host: string;
  /** 썸네일 색과 비슷한 활동을 가르는 분류(`./categories.ts`). `category` 는 원문의 분류 이름이다. */
  categoryCode: string;
  category: string;
  target?: string;
  /** 아래 날짜는 모두 `YYYY-MM-DD` 다. 원문에 없으면 빠진다. */
  recruitStart?: string;
  recruitEnd?: string;
  activityStart?: string;
  activityEnd?: string;
  /** 모집 인원(`20명`). 원문에 숫자로 적힌 글에만 있다. */
  capacity?: string;
  region?: string;
  benefits?: string;
  /** 총상금(만원). 공모전에만 있고, 원문에 0 으로 적힌 글은 비운다. */
  reward?: number;
  /** 주최 기관 유형(`공공기관/공기업`). */
  organizationType?: string;
  applyMethod?: string;
  applyUrl?: string;
  homepageUrl?: string;
  /** 링커리어 썸네일(없으면 포스터) 이미지 주소. */
  thumbnailUrl?: string;
  /** 오공고에 등록된 주최사 로고. 수집할 때 회사명으로 찾아 넣는다(`features/activity-sync`). */
  logoUrl?: string;
  /** 링커리어 상세 본문 HTML(허용 태그만 남긴 값). 목록 조회에서는 비어 있다. */
  detailHtml?: string;
  /** 링커리어 원문 주소. 상세의 출처 표시에 쓴다. */
  sourceUrl: string;
}
