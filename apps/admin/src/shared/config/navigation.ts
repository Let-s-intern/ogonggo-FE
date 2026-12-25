/**
 * 좌측 메뉴이자 라우트 목록. PRD `.claude/tasks/memos/prd-admin-console.md` 의 메뉴 트리와
 * 라우팅 표를 한 곳에 적은 것이다.
 *
 * 메뉴와 라우트가 이 배열 하나에서 나온다(`@/app/routes.tsx`). 둘을 따로 적으면 메뉴에는 있고
 * 라우트에는 없는 항목이 생기고, 그건 눌러 봐야 안다.
 */

export interface NavItem {
  /** 절대 경로. 대시보드만 `/` 이고 나머지는 `/구역/화면` 이다. */
  path: string;
  label: string;
  /**
   * 아직 만들지 않은 화면. 회색으로 누를 수 없게 나가고 라우트도 없다.
   *
   * 메뉴에서 빼지 않는 이유는, 빼 두면 무엇이 남았는지 화면 위에서 볼 수 없기 때문이다.
   * 눌러서 빈 화면이 나오는 것보다 눌리지 않는 편이 낫다.
   */
  disabled?: boolean;
  /**
   * `path` 밖에 있지만 이 항목에 속한 화면의 주소 앞부분. 이 주소와 그 아래 화면에서도 이 항목이 켜지고, 헤더 구역도
   * 이 항목의 구역이 된다(`navAreaOf`).
   *
   * 목록이 탭 페이지로 옮겨 가도 상세는 옛 주소에 남는 경우를 위해 둔다. 회원 상세(`/members/companies/:memberId`)가
   * 그렇다. 없으면 새로 연 상세가 서비스 구역으로 뜨고 메뉴 어디도 켜지지 않는다.
   */
  relatedPaths?: string[];
}

/**
 * 맨 위 헤더의 구역. 좌측 메뉴는 고른 구역의 묶음만 보인다(2026-11-05 사용자 — 비즈니스 광고 구매 기능이 들어올
 * 예정이라 비즈니스 관련 메뉴를 따로 본다). 라우트는 구역과 상관없이 모두 열려 있다.
 */
// `service` 는 취준생이 쓰는 오공고 서비스(웹·앱) 운영, `business` 는 비즈니스 회원(기업·교육기관) 운영이다. 처음에는
// `유저` 라 불렀다가 사용자 요청으로 `서비스` 로 바꿨다(2026-11-05). `developer` 는 개발자가 쓰는 설정·운영 도구·로그다
// (2026-11-24 사용자, PRD `prd-ad-price-feature-flag.md` 5.6).
export type NavArea = 'service' | 'business' | 'developer';

export const NAV_AREAS: { area: NavArea; label: string }[] = [
  { area: 'service', label: '서비스' },
  { area: 'business', label: '비즈니스' },
  { area: 'developer', label: '디벨로퍼' },
];

export interface NavSection {
  /** 이 묶음이 속한 헤더 구역. */
  area: NavArea;
  /**
   * 상위 묶음 제목. 하위가 하나뿐인 구역은 제목을 두지 않는다 — 제목과 항목이 같은 말을 두 번
   * 하게 되고, 메뉴만 한 단 깊어진다. 대시보드·통계가 그렇다.
   */
  title?: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    area: 'service',
    title: '콘텐츠',
    items: [
      { path: '/content/jobs', label: '채용공고' },
      // `/content/jobs/...` 아래에 두면 메뉴 링크(`end` 없음)가 `채용공고` 까지 함께 켠다. `반려한 문의` 와 같은 이유다.
      { path: '/content/new-jobs', label: '오늘 올라온 공고' },
      // 서버가 기업관 회사에 잇지 못한 채용공고를 직접 잇는 곳. `/content/jobs/...` 아래에 두지 않는 이유는 위와 같다.
      { path: '/content/company-job-link', label: '기업관 미연결 공고' },
      { path: '/content/bootcamps', label: '부트캠프' },
      { path: '/content/side-studies', label: '사이드·스터디' },
      { path: '/content/concerns', label: '취준고민' },
    ],
  },
  {
    area: 'business',
    /*
     * 비즈니스 회원이 등록한 채용공고·부트캠프만 모아 본다. 서비스 구역 `콘텐츠` 의 같은 화면을 등록 경로만 묶어 쓴다
     * (2026-11-05 사용자). 구역의 첫 화면이다.
     */
    title: '콘텐츠',
    items: [
      { path: '/business/jobs', label: '채용공고' },
      { path: '/business/bootcamps', label: '부트캠프' },
    ],
  },
  {
    area: 'business',
    /*
     * 비즈니스 회원이 올린 채용공고·부트캠프를 지면에 올릴지 정하는 곳이다. 들어온 신청을 보고(검수 대기), 반려한 것을
     * 따로 본다(2026-11-05 사용자, `채용공고·부트캠프 등록 - 신청, 반려`).
     *
     * 광고 신청 화면은 광고 시스템 브랜치(537)의 화면이 들어올 때 아래 `광고` 에 더한다. 화면이 없는 메뉴는 두지 않는다.
     */
    title: '채용공고·부트캠프 등록',
    items: [
      { path: '/ads/review', label: '신청' },
      { path: '/ads/rejections', label: '반려' },
    ],
  },
  {
    area: 'business',
    /*
     * 홈의 배너 자리(홈 상단·홈 하단·공고 상세)에 무엇을 걸지 정한다(이슈 #573, 2026-11-06 사용자). 지금은 오공고 자체 홍보
     * 배너가 대부분이지만 돈을 받고 싣는 배너도 여기서 건다. 광고 상품은 파는 광고(배너 자리마다 하나, 인스타·카카오 등)를
     * 정하고, 배너 세팅이 그 자리의 상품에 배너를 건다(BE LC-3583). 광고 신청 한 건이 곧 계약 한 행이라, 승인 전은
     * `유료 광고 신청`, 승인은 `광고 계약` 으로 나눠 본다. 광고주·광고 공고·채널 광고·캘린더 화면은 백엔드에 API 가 없어
     * 지웠다(2026-11-09 사용자, PRD `prd-ad-backend-sync.md` D1).
     *
     * 무료 홍보 신청은 계약이 아니라 광고 문의 테이블에 쌓여 아래 `무료 홍보` 로 나눴다(2026-11-10 사용자).
     */
    title: '광고',
    items: [
      { path: '/business/advertisement-applications', label: '유료 광고 신청' },
      { path: '/business/advertisement-contracts', label: '광고 계약' },
    ],
  },
  {
    area: 'business',
    /*
     * 파는 광고 상품과 그 자리에 거는 배너. 신청·계약을 처리하는 `광고` 와 달리 한 번 정해 두는 설정이다(2026-11-09 사용자).
     *
     * 기업회원 공고 우선 노출도 여기 둔다(2026-11-09 사용자). 비즈니스 회원 공고를 공개 목록 맨 앞에 둘지 정하는 전체
     * 스위치와 공고별 설정이다(2026-11-05 사용자). 광고 구좌가 열리기 전까지의 임시 혜택이다.
     */
    title: '광고 설정',
    items: [
      { path: '/business/advertisement-products', label: '광고 상품' },
      { path: '/business/banners', label: '배너 세팅' },
      // 목록·상세 옆 광고 카드 자리(PRD prd-business-report.md 6.8). 배너 세팅과 같은 모양이다.
      { path: '/business/ad-postings', label: '광고 공고 세팅' },
      { path: '/placements/company-priority', label: '기업회원 공고 우선 노출' },
    ],
  },
  {
    area: 'business',
    /*
     * 무료 홍보 신청. 광고 문의 테이블의 무료 홍보 문의만 본다. 유료 광고와 섞이지 않게 `광고` 에서 나눴다(2026-11-10
     * 사용자).
     */
    title: '무료 홍보',
    items: [
      { path: '/business/ad-inquiries', label: '무료 홍보 신청' },
      // `/business/ad-inquiries/rejected` 로 두면 메뉴 링크(`end` 없음)가 `무료 홍보 신청` 까지 함께 켠다.
      { path: '/business/rejected-ad-inquiries', label: '반려한 무료 홍보' },
    ],
  },
  {
    area: 'service',
    /*
     * 사용자 화면의 어느 자리에 무엇을 보일지 정하는 곳이다. 콘텐츠 하나하나를 보고 고치는
     * 콘텐츠 구역과 달라 따로 묶는다.
     */
    title: '지면',
    items: [
      { path: '/placements/pick-jobs', label: '오공고 PICK 공고' },
      { path: '/placements/recommend-weights', label: '추천 로직 가중치' },
    ],
  },
  {
    area: 'service',
    title: '회원',
    items: [{ path: '/members/users', label: '일반 회원' }],
  },
  {
    // 영업 진행을 보는 곳(시안 v13 ①). 리드 단계별 칸반과 영업 대상 목록이다. 칸반의 목록·캘린더 보기는 백엔드 확장 뒤에
    // 더한다.
    area: 'business',
    title: '세일즈',
    items: [
      // 매출(딜 기준)은 보드의 `매출` 탭이다(`?view=revenue`). 옛 `/sales/revenue` 는 그 탭으로 넘어간다.
      { path: '/sales/board', label: '세일즈 보드' },
      // 비즈니스 회원, 리드, 고객사 목록을 한 페이지의 탭으로 모았다(PRD prd-sales-editable-options.md). 비즈니스 구역의
      // `회원` 묶음에 따로 있던 세 항목이다. 회원 상세는 옛 주소 그대로라 이 항목에 묶는다.
      { path: '/sales/accounts', label: '회원·리드·고객사', relatedPaths: ['/members/companies'] },
    ],
  },
  {
    area: 'service',
    title: '고객지원',
    items: [
      { path: '/support/notices', label: '공지사항' },
      { path: '/support/feedbacks', label: '서비스 의견' },
    ],
  },
  {
    area: 'service',
    /*
     * 보내는 화면과 지난 발송을 보는 화면을 나누고, 전송 내역은 채널마다 따로 둔다. 관리자 발송뿐 아니라 댓글 푸시·
     * 알림톡·이메일도 있어 `고객지원` 에 두기에는 범위가 넓다. 내역 화면은 같은 페이지가 채널만 바꿔 그린다
     * (`pages/notification-history`). 슬랙 전송 내역은 내부 알림 기록이라 디벨로퍼 구역 `로그` 에 있다.
     */
    title: '알림',
    items: [
      { path: '/notifications/send', label: '푸시 알림 전송' },
      { path: '/notifications/history/push', label: '푸시 전송 내역' },
      { path: '/notifications/history/alimtalk', label: '알림톡 전송 내역' },
      { path: '/notifications/history/email', label: '이메일 전송 내역' },
    ],
  },
  {
    area: 'service',
    items: [{ path: '/stats', label: '통계' }],
  },
  {
    area: 'developer',
    // 코드가 이 key 로 플래그를 읽는다. 새 플래그는 그 기능의 배포 SQL 로 들어오므로 화면에는 만드는 기능이 없다.
    title: '설정',
    items: [{ path: '/developer/feature-flags', label: 'Feature Flag' }],
  },
  {
    area: 'developer',
    /*
     * 비용 때문에 평소 꺼 두는 리대시·크롤러 EC2 를 쓸 때만 켠다(BE LC-3616, 2026-11-15 요청). 콘텐츠·회원 운영과 성격이
     * 달라 따로 둔다. 서비스 구역에 있다가 디벨로퍼 구역으로 옮겼다(2026-11-24). 주소는 그대로다.
     */
    title: '운영 도구',
    items: [
      { path: '/tools/servers', label: '리대시·크롤러 서버' },
      // 고용24 채용정보를 매일 받을 때 어느 직군의 공고를 받을지 켜고 끈다(BE `AdminWork24JobFieldApi`).
      { path: '/tools/work24-job-fields', label: '고용24 수집 직군' },
    ],
  },
  {
    area: 'developer',
    // 프리뷰와 운영 배포를 둘 다 보는 곳이라 `운영 도구` 에서 따로 뺐다(2026-11-26 사용자). 주소(`/tools/previews`)는 처음 만든
    // 그대로 둔다.
    title: '배포',
    items: [{ path: '/tools/previews', label: '배포 현황' }],
  },
  {
    area: 'developer',
    // 슬랙 전송 내역. 서비스 구역 `알림` 에 있다가 옮겼다(2026-11-24). 주소는 그대로다.
    title: '로그',
    items: [{ path: '/notifications/history/slack', label: '슬랙 전송 내역' }],
  },
];

/** 메뉴 화면(목록) 주소 그대로일 때의 구역. 상세·수정처럼 메뉴에 없는 주소는 `undefined` 다. */
export function menuAreaOf(pathname: string): NavArea | undefined {
  return NAV_SECTIONS.find((section) => section.items.some((item) => item.path === pathname))?.area;
}

const LAST_AREA_KEY = 'ogonggo-admin:last-nav-area';

/**
 * 헤더에 켤 구역. 메뉴 화면에 들어오면 그 메뉴의 구역이고, 상세·수정처럼 메뉴에 없는 화면은 직전 구역을 그대로 둔다
 * (2026-11-10 사용자: 비즈니스에서 채용공고 상세(`/content/jobs/:id`)를 열거나 뒤로가기를 하면 서비스로 바뀌어 불편했다).
 * 직전 구역은 탭에 남겨 새로고침해도 이어진다. 처음 들어온 상세는 주소 앞부분으로 정한다(`navAreaOf`).
 */
export function stickyNavAreaOf(pathname: string): NavArea {
  const menuArea = menuAreaOf(pathname);
  let area = menuArea;
  if (!area) {
    try {
      const saved = sessionStorage.getItem(LAST_AREA_KEY);
      area = NAV_AREAS.some((item) => item.area === saved) ? (saved as NavArea) : undefined;
    } catch {
      area = undefined;
    }
  }
  const resolved = area ?? navAreaOf(pathname);
  try {
    sessionStorage.setItem(LAST_AREA_KEY, resolved);
  } catch {
    // 저장소를 쓸 수 없으면 주소로만 정한다.
  }
  return resolved;
}

/** 메뉴 항목의 `relatedPaths` 화면이거나 그 아래 화면인지. */
export function isRelatedPathOf(item: NavItem, pathname: string): boolean {
  return (
    item.relatedPaths?.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ?? false
  );
}

/**
 * 경로가 속한 구역. 메뉴에 없는 경로(상세 등)는 같은 앞부분을 가진 메뉴 항목(`relatedPaths` 포함)의 구역이고, 없으면
 * 서비스다.
 */
export function navAreaOf(pathname: string): NavArea {
  const section = NAV_SECTIONS.find((candidate) =>
    candidate.items.some(
      (item) =>
        (item.path !== '/' && (pathname === item.path || pathname.startsWith(`${item.path}/`))) ||
        isRelatedPathOf(item, pathname),
    ),
  );
  return section?.area ?? 'service';
}

/** 구역의 첫 화면. 헤더에서 구역을 바꾸면 이리로 간다. */
export function firstPathOf(area: NavArea): string {
  const item = NAV_SECTIONS.filter((section) => section.area === area)
    .flatMap((section) => section.items)
    .find((candidate) => !candidate.disabled);
  return item?.path ?? '/';
}
