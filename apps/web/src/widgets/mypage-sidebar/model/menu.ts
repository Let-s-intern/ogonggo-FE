/** 마이페이지 메뉴 한 줄. */
export interface MyPageMenuItem {
  href: string;
  label: string;
}

/**
 * 일반 회원 메뉴 셋. 순서와 문구는 v11 목업(`docs/asset/v11/`)의 상단 탭 그대로다.
 *
 * v7 의 넷 가운데 `신청 현황`(`/mypage/applications`)이 빠지고, `스크랩한 공고` 가 칸반의 제목이던
 * `지원 · 신청 관리` 로 이름을 바꿔 맨 앞에 왔다. 칸반이 스크랩부터 최종 합격까지 한 화면에서
 * 다루므로 v11 은 신청 현황을 따로 두지 않는다. 경로는 지우지 않아 주소로는 들어갈 수 있다.
 *
 * **첫 항목이 바뀌면 `/mypage` 가 보내는 곳도 바뀐다**(`myPageHomeFor`). v11 부터는
 * `지원 · 신청 관리`(`/mypage/scraps`)다.
 */
export const USER_MYPAGE_MENU: readonly MyPageMenuItem[] = [
  { href: '/mypage/scraps', label: '지원 · 신청 관리' },
  { href: '/mypage/posts', label: '작성한 모집글' },
  { href: '/mypage/profile', label: '개인 정보' },
];

/**
 * 산업 트렌드 리포트 판매의 `내 리포트`. v11 목업에 없는 항목이라 디자인 확인 전 제안(맨 뒤, 이름 `내 리포트`)이다.
 * `USER_MYPAGE_MENU` 에 넣지 않은 이유는 플래그가 켜졌을 때만 보여야 해서다 — 그 배열의 첫 항목이
 * `/mypage` 가 보내는 곳(`myPageHomeFor`)이라 상수는 그대로 두고 `myPageMenuFor` 가 뒤에 붙인다.
 */
export const REPORTS_MYPAGE_MENU_ITEM: MyPageMenuItem = {
  href: '/mypage/reports',
  label: '내 리포트',
};

/**
 * `reports` 는 산업 트렌드 리포트 판매 플래그가 켜졌는지다. 일반 회원 메뉴 맨 뒤에 `내 리포트` 를 붙인다.
 */
export function myPageMenuFor(options: { reports?: boolean } = {}): readonly MyPageMenuItem[] {
  return options.reports ? [...USER_MYPAGE_MENU, REPORTS_MYPAGE_MENU_ITEM] : USER_MYPAGE_MENU;
}

/** 마이페이지의 첫 화면. `/mypage` 가 여기로 보낸다. */
export function myPageHomeFor(): string {
  return USER_MYPAGE_MENU[0]!.href;
}

/**
 * 모바일 마이페이지의 첫 화면. 여기서는 사이드바(프로필 카드와 메뉴)가 곧 화면이다. 데스크톱은
 * 전처럼 첫 메뉴로 넘긴다(`app/(site)/mypage/page.tsx`).
 */
export function isMyPageIndex(pathname: string): boolean {
  return pathname === '/mypage';
}

/**
 * 모바일 하위 화면 머리(`< 작성한 모집글`)의 제목과 `<` 가 가는 곳
 * (`docs/asset/v10 mobile/작성한 모집글.png`). 제목은 각 `page.tsx` 의 `metadata.title` 과 같다.
 * 작성·수정 화면은 자기 목록으로, 목록 화면은 메뉴 첫 화면으로 돌아간다.
 *
 * 일반 회원의 탭 화면(`지원 · 신청 관리`·`작성한 모집글`·`개인 정보`)은 여기 없다. 모바일도
 * 데스크톱처럼 `마이페이지` 제목과 상단 탭을 달고, 머리는 작성·수정 화면에만 붙는다.
 */
const MOBILE_HEADERS: readonly { pattern: RegExp; title: string; back: string }[] = [
  { pattern: /^\/mypage\/posts\/new$/, title: '모집글 작성', back: '/mypage/posts' },
  { pattern: /^\/mypage\/posts\/[^/]+\/edit$/, title: '모집글 수정', back: '/mypage/posts' },
];

export function myPageMobileHeaderOf(
  pathname: string,
): { title: string; back: string } | undefined {
  const found = MOBILE_HEADERS.find(({ pattern }) => pattern.test(pathname));
  return found ? { title: found.title, back: found.back } : undefined;
}
