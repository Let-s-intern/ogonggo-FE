'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useState, useSyncExternalStore } from 'react';
import { Button, MenuItem, cn } from '@ogonggo/ui';
import { isSignedIn, subscribeTokens } from '@/shared/api/authTokens';
import { useMyAccount } from '@/shared/api/useMyAccount';
import { useFeatureFlag } from '@/shared/api/useFeatureFlag';
import { ACTIVITIES_FLAG } from '@/entities/activity/model/activitiesFlag';
import { COMPANY_HALL_FLAG } from '@/entities/company/model/companyHallFlag';
import { NotificationBell } from '@/features/notification-inbox';
import { PushConsentBanner } from '@/features/push-notification';
import { companyJobRegisterLink } from '@/shared/lib/companyJobRegister';
import { myPageHomeFor, myPageMobileHeaderOf } from '@/widgets/mypage-sidebar';
import { bizUrl, onBizLinkClick } from '@/shared/api/bizHandoff';
import { ReportEntry } from '@/widgets/report-entry';
import { AccountMenu } from './AccountMenu';
import { CommunityMenu } from './CommunityMenu';
import { MobileSiteHeader } from './MobileSiteHeader';
import { Logo } from '@/shared/ui/Logo';
import { NAV_ITEMS } from './navItems';
import { ReportNavLabel } from './ReportNavLabel';
import { ServiceLogoToggle } from './ServiceLogoToggle';

/**
 * 어드민 콘솔 주소(`apps/admin`). 웹과 다른 도메인이라 경로가 아니라 오리진을 통째로 받는다.
 *
 * 비어 있으면 `어드민` 항목을 그리지 않는다. `undefined/` 로 가는 링크를 두면 누르는 순간 이 도메인의
 * 404 가 떠서 원인이 주소 설정이라는 것이 보이지 않는다. 값을 넣는 방법은 `.env.example` 에 적었다.
 */
const ADMIN_ORIGIN = process.env.NEXT_PUBLIC_ADMIN_ORIGIN;

/**
 * `home.png`·`교육부트캠프.png`의 상단 헤더. 현재 경로에 밑줄이 붙어야 해서 `usePathname`을
 * 쓰는 클라이언트 컴포넌트다.
 *
 * 데스크톱은 두 줄이다. 맨 위 얇은 띠에 서비스 토글 `[렛츠커리어 | 오늘의 공고]`(`ServiceLogoToggle`)가
 * 있고, 그 아래 줄에 오공고 심볼 로고(`docs/asset/v3 변경사항/오공고 로고.svg`, 52x25)와 메뉴, 우측 링크가
 * 있다. 글자가 없는 마크라 로고 링크의 이름은 `aria-label`로 붙인다.
 *
 * 토글은 렛츠커리어 마크를 누르면 렛츠커리어 웹으로 로그인을 이어 가고, 로고는 홈이다. 로그인했으면 이 띠의
 * 오른쪽 끝에 알림 아이콘이 있고, 누르면 그 아래로 알림 패널이 열린다(`NotificationBell`). 이 기기에서 푸시를
 * 아직 켜지 않았으면 그 패널 맨 위에 `푸시 알림 받기 / 켜기` 안내가 붙고, 켜면 사라진다(`PushConsentBanner`, 이슈 #655).
 * 모바일 알림함과 같은 자리다. 전에는 윗줄 아이콘 왼쪽의 버튼이었다.
 * 알림 아이콘 바로 왼쪽에는 비즈 오공고로 가는 `기업 서비스` 알약이 늘 있다. `취준 고민`·`공지사항`·`오공고 커뮤니티` 는 아래 줄
 * 우측 `{이름} 님` 바로 왼쪽의 `커뮤니티`(`CommunityMenu`)를 누르면 펼쳐진다(운영 요청, 이슈 #680). 모바일은 윗줄에 자리가 없어
 * 햄버거 메뉴의 `커뮤니티`·`기업 서비스` 묶음에 둔다(`MobileSiteHeader`).
 *
 * 우측은 `공고 달력`·`커뮤니티`, 그리고 로그인했으면 `[사람] {이름} 님` 이다. 데스크톱의 `공고 등록` 은 뺐다 — 기업은 윗줄의
 * `기업 서비스` 로 비즈 오공고에 간다(이슈 #680). 모바일 햄버거의 `공고 등록하기` 는 남아 있다(`register`).
 * `{이름} 님` 은 `마이페이지`·`로그아웃` 을 펼치는 드롭다운이고, 관리자에게는 `어드민` 이, 기업 회원에게는
 * `비즈 오공고` 가 더해진다(`AccountMenu`, `showAdmin`·`showBiz`). `로그아웃` 은 마이페이지의 `개인 정보`·`기업/기관 정보`
 * 화면 아래와 모바일 햄버거 메뉴에도 있다.
 *
 * 맨 오른쪽은 토큰 유무로 갈린다. 없으면 "로그인"(`/login`), 있으면 "{이름} 님". 토큰이 브라우저 저장소에만
 * 있어 서버는 알 수 없으므로 서버 렌더와 첫 하이드레이션은 "로그인" 으로 그리고, 그 직후 저장소를 읽어
 * 바꾼다(`useSyncExternalStore` 의 서버 스냅샷).
 *
 * 좌측 메뉴는 `MenuItem`이 그린다(`docs/asset/v3-1/menu/`). 밑줄은 그 컴포넌트의 `current`
 * 상태고, 36px 상자의 맨 아래에 있어 전보다 7px 내려온다 — 목업의 밑줄도 글자에서 그만큼
 * 떨어져 있다. 글자 크기만 `text-sm`으로 덮어쓰는 이유는
 * `.claude/tasks/memos/결정-menuitem-글자크기-2026-09-21.md`에 적었다.
 *
 * 모바일(`md` 미만)은 이 줄을 숨기고 `MobileSiteHeader` 가 그린다 — 두 줄 헤더와 햄버거 메뉴
 * (`docs/asset/v9 mobile/`). 경로와 역할로 정하는 값(`registerHref` 등)은 여기서 한 번만 계산해
 * 넘긴다.
 *
 * 우측 메뉴의 활성 표시는 좌측과 다르다. 좌측은 밑줄인데, 우측은 목업
 * (`docs/asset/공고달력.png`)의 `공고 달력` 화면에서도 밑줄이 없다 — 헤더 높이를 꽉 채우는
 * 좌측 탭과 달리 우측은 가운데 정렬된 짧은 줄이라 밑줄이 붙을 자리가 없다. 그래서 글자색만
 * 진해진다.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const calendarActive = pathname.startsWith('/calendar');
  const reportsActive = pathname.startsWith('/reports');
  const activitiesActive = pathname.startsWith('/activities');
  const companiesActive = pathname.startsWith('/companies');
  // 대외활동·기업관 플래그가 켜졌을 때만 해당 메뉴를 보인다. 읽는 동안은 꺼짐이라 메뉴가 늦게 나타난다(`useFeatureFlag`).
  const activitiesEnabled = useFeatureFlag(ACTIVITIES_FLAG);
  const companyHallEnabled = useFeatureFlag(COMPANY_HALL_FLAG);
  const signedIn = useSyncExternalStore(subscribeTokens, isSignedIn, () => false);
  const accountState = useMyAccount();
  const role = accountState.kind === 'ready' ? accountState.account.role : undefined;

  /*
   * 비즈 오공고로 보낸다. 기업 회원이면 등록 폼으로 로그인을 들고 가고, 그 밖에는 biz 기업 회원 **로그인**으로
   * 간다. `ForBusinessBanner` 의 같은 버튼과 같은 규칙이다(`shared/lib/companyJobRegister.ts`).
   */
  const register = companyJobRegisterLink(role);

  /*
   * 마이페이지 첫 화면(`myPageHomeFor`). 기업 회원도 같은 곳으로 보낸다 — `MyPageLayout` 이 비즈
   * 오공고로 다시 보낸다.
   */
  const myPageHref = myPageHomeFor();
  const myPageActive = pathname.startsWith('/mypage');
  /*
   * 모바일은 마이페이지 첫 화면(메뉴)으로 보낸다. `< 제목` 머리가 붙는 화면에서는 이 헤더가
   * 숨고 그 머리가 대신한다(`docs/asset/v10 mobile/`). 일반 회원의 탭 화면에는 머리가 없어
   * 헤더가 그대로 보인다.
   */
  const myPageMobileHref = '/mypage';
  const hiddenOnMobile = myPageMobileHeaderOf(pathname) !== undefined;

  /*
   * 관리자에게만 어드민 콘솔로 가는 항목을 보인다. 역할을 아직 모르는 동안에는 그리지 않는다 —
   * 마이페이지처럼 한쪽으로 찍어 둘 수 없다. 마이페이지는 틀려도 `MyPageLayout` 의 역할 가드가
   * 되돌려 주지만, 여기서 찍는 쪽이 `ADMIN` 이면 일반·기업 회원 모두에게 관리자 입구가 잠깐
   * 보이고 그것을 되돌려 줄 가드가 헤더에는 없다. 그래서 늦게 나타나는 쪽을 택한다.
   */
  const showAdmin = role === 'ADMIN' && Boolean(ADMIN_ORIGIN);
  /** 기업 회원에게만 비즈 오공고로 가는 항목을 보인다(이슈 #649). */
  const showBiz = role === 'COMPANY';

  /** `{이름} 님` 의 이름. 마이페이지 껍데기(`MyPageLayout`)와 같은 규칙이다. */
  const account = accountState.kind === 'ready' ? accountState.account : undefined;
  const accountName =
    role === 'COMPANY' ? account?.companyProfile?.managerName : account?.profile?.name;

  /** 데스크톱의 드롭다운(커뮤니티, 알림 패널, `{이름} 님` 메뉴) 중 열린 것. 하나가 열리면 나머지는 닫힌다. */
  const [openMenu, setOpenMenu] = useState<'community' | 'notifications' | 'account' | null>(null);
  const toggleMenu = (menu: 'community' | 'notifications' | 'account') => (open: boolean) =>
    setOpenMenu((current) => (open ? menu : current === menu ? null : current));

  return (
    <header
      className={cn('border-b border-gray-200 bg-white', hiddenOnMobile && 'hidden md:block')}
    >
      <MobileSiteHeader
        pathname={pathname}
        signedIn={signedIn}
        register={register}
        myPageHref={myPageMobileHref}
        adminOrigin={showAdmin ? ADMIN_ORIGIN : undefined}
        showBiz={showBiz}
      />
      {/* 탭이 넷이 되어 md 경계(768px)의 여유가 줄었다. 이름이 5자 이상이거나 관리자 계정이면 768px 에서 탭과
          우측 글자가 음절 사이에서 줄바꿈되므로(실측) `whitespace-nowrap` 으로 막고, 탭 사이는 lg 미만에서만
          16px 로 좁힌다. */}
      {/* 토글과 `기업 서비스` 알약은 띠 높이(40px)의 위아래 가운데에 둔다. 위에만 여백(`pt-2`)을 두면 28px 알약이
          아래 선에 붙어 보였다. 아래의 아주 연한 가로선(`gray-100`)은 화면 끝까지 닿아야 해서 폭을 제한한 안쪽
          상자가 아니라 이 바깥 상자에 둔다. */}
      <div className="hidden border-b border-gray-100 md:block">
        <div className="mx-auto flex h-10 max-w-page-padded items-center justify-between px-5 whitespace-nowrap">
          <ServiceLogoToggle size="desktop" />
          {/* 알림 아이콘은 이 띠의 오른쪽 끝이다(사용자 결정). 아래 메뉴 줄은 768px 에서 여유가 없다.
              `기업 서비스` 는 알림 아이콘 바로 왼쪽이고, 로그인하지 않아 아이콘이 없으면 오른쪽 끝이다. */}
          <div className="flex items-center gap-3">
            {/* 비즈 오공고(다른 도메인)로 가서 `a` 다. 기업 회원은 웹 로그인을 들고 간다(`bizHandoff`). */}
            <a
              href={bizUrl('/')}
              onClick={showBiz ? onBizLinkClick('/') : undefined}
              className="flex h-7 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-700 transition-colors hover:text-gray-900"
            >
              기업 서비스
            </a>
            {signedIn ? (
              <NotificationBell
                open={openMenu === 'notifications'}
                onOpenChange={toggleMenu('notifications')}
                top={<PushConsentBanner className="mx-4 mb-3 shrink-0" />}
              />
            ) : null}
          </div>
        </div>
      </div>
      <div className="mx-auto hidden h-14 max-w-page-padded items-stretch justify-between px-5 whitespace-nowrap md:flex">
        <div className="flex items-center gap-6 lg:gap-10">
          <Link href="/" aria-label="오늘의 공고 홈">
            <Logo className="h-[25px] w-[52px] text-blue-500" />
          </Link>
          <nav className="flex items-stretch gap-3 lg:gap-6">
            {/* `취준 고민` 은 오른쪽 `커뮤니티` 안에 있다(`CommunityMenu`). `NAV_ITEMS` 는 모바일 하단 탭과 함께 쓴다. */}
            {NAV_ITEMS.filter(({ href }) => href !== '/concerns').map(
              ({ href, label, matches }) => {
                const active = matches(pathname);
                return (
                  <Fragment key={href}>
                    <Link href={href} aria-current={active ? 'page' : undefined}>
                      <MenuItem
                        state={active ? 'current' : 'default'}
                        className={cn('text-sm', active && 'font-semibold')}
                      >
                        {label}
                      </MenuItem>
                    </Link>
                    {/* 시안의 자리는 `교육 · 부트캠프` 바로 뒤다. 플래그가 켜졌을 때만 있어 `NAV_ITEMS` 에 넣지 않는다. */}
                    {href === '/bootcamps' && activitiesEnabled && (
                      <Link href="/activities" aria-current={activitiesActive ? 'page' : undefined}>
                        <MenuItem
                          state={activitiesActive ? 'current' : 'default'}
                          className={cn('text-sm', activitiesActive && 'font-semibold')}
                        >
                          대외활동 · 공모전
                        </MenuItem>
                      </Link>
                    )}
                  </Fragment>
                );
              },
            )}
            {/* 기업관(`/companies`). 산업 리포트의 반짝이는 별이 오른쪽 이웃 글자에 붙어 보여 그 앞에 둔다. 모바일 하단 탭은 다섯 칸이라 `NAV_ITEMS` 에 넣지 않고 햄버거 메뉴의 `공고` 묶음에 둔다. */}
            {companyHallEnabled && (
              <Link href="/companies" aria-current={companiesActive ? 'page' : undefined}>
                <MenuItem
                  state={companiesActive ? 'current' : 'default'}
                  className={cn('text-sm', companiesActive && 'font-semibold')}
                >
                  기업 탐색
                </MenuItem>
              </Link>
            )}
            {/* `NAV_ITEMS` 는 모바일 하단 탭(다섯 칸)과 함께 쓰는 상수라 여기에 더하지 않는다. 산업 트렌드 리포트 플래그가
                켜졌을 때만 `기업 탐색` 오른쪽(메뉴 맨 끝)에 둔다. 읽는 동안은 꺼짐이라 메뉴가 늦게 나타난다(`ReportEntry`). */}
            <ReportEntry>
              <Link href="/reports" aria-current={reportsActive ? 'page' : undefined}>
                <MenuItem
                  state={reportsActive ? 'current' : 'default'}
                  className={cn('text-sm', reportsActive && 'font-semibold')}
                >
                  <ReportNavLabel>산업 리포트</ReportNavLabel>
                </MenuItem>
              </Link>
            </ReportEntry>
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm font-medium text-gray-500 lg:gap-6">
          <Link
            href="/calendar"
            aria-current={calendarActive ? 'page' : undefined}
            className={cn(
              'transition-colors hover:text-gray-900',
              calendarActive && 'font-semibold text-gray-900',
            )}
          >
            공고 달력
          </Link>
          <CommunityMenu
            pathname={pathname}
            open={openMenu === 'community'}
            onOpenChange={toggleMenu('community')}
          />
          {signedIn ? (
            <AccountMenu
              name={accountName}
              myPageHref={myPageHref}
              myPageActive={myPageActive}
              adminOrigin={showAdmin ? ADMIN_ORIGIN : undefined}
              showBiz={showBiz}
              open={openMenu === 'account'}
              onOpenChange={toggleMenu('account')}
            />
          ) : (
            <Button size="sm" asChild>
              <Link href="/login">로그인</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
