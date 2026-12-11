'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import {
  type MyAccountResponse,
  type SuccessResponseMyAccountResponse,
  getMyAccount,
} from '@ogonggo/api';
import { Button, cn } from '@ogonggo/ui';
import { isSignedIn } from '@/shared/api/authTokens';
import { BIZ_DASHBOARD_PATH, goToBiz } from '@/shared/api/bizHandoff';
import { useFeatureFlag } from '@/shared/api/useFeatureFlag';
import {
  MyPageProfileCard,
  MyPageSidebar,
  MyPageTabs,
  isMyPageIndex,
  myPageMenuFor,
  myPageMobileHeaderOf,
} from '@/widgets/mypage-sidebar';
import { MyReports } from '@/widgets/my-reports';
import { INDUSTRY_TREND_REPORT_SALE_FLAG } from '@/widgets/report-entry';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; account: MyAccountResponse }
  | { kind: 'error' };

export interface MyPageLayoutProps {
  children: ReactNode;
}

/**
 * `/mypage` 아래 모든 화면이 공유하는 껍데기(v4 PRD 1 절). 본문은 라우트가 넘긴다.
 *
 * 계정 읽기와 로그인 가드는 `views/signup/ui/CareerSignUpPage.tsx` 와 같은 방식이다 — 토큰이
 * 브라우저 저장소에만 있어 서버에서는 로그인 여부를 알 수 없으므로 첫 렌더 뒤에 본다.
 * 로그인하지 않았으면 `/login` 으로 보내고, 돌아올 곳으로 지금 경로를 실어 준다.
 * 기업 회원은 비즈 오공고 대시보드로 보낸다 — 기업 마이페이지는 비즈 오공고(`apps/business`)로 옮겨
 * 웹에서 지웠다. 웹의 로그인을 들고 간다(`goToBiz`).
 * **관리자는 일반 회원과 같게 다룬다**(`prd-mypage-admin-access.md`). 관리자도 스크랩과
 * 모집글을 쌓으므로 볼 자리가 있어야 하고, 관리자 계정으로 화면을 확인할 수 없는 것이
 * 개발을 막고 있었다.
 *
 * **일반 회원은 사이드바 대신 상단 탭이다**(v11 `docs/asset/v11/`). 제목 아래 탭 셋이 가로로
 * 놓이고 본문이 폭을 다 쓴다. 모바일도 같다 — 메뉴 화면을 한 번 거쳐야 내용이 보이는 것이 불편해
 * 데스크톱과 맞췄다(`/mypage` 는 첫 탭으로 보낸다). 작성·수정 화면만 모바일에서 탭 대신 `< 제목`
 * 머리를 단다(`myPageMobileHeaderOf`). `< 제목` 머리가 붙는 화면에서는 사이트 헤더가 숨는다(`SiteHeader`).
 *
 * 본문(`children`) 은 계정을 기다리지 않고 바로 그린다. 계정은 사이드바의 프로필 카드만
 * 쓰고, 그 카드는 값이 올 때까지 회색 막대로 자리를 잡는다.
 */
export function MyPageLayout({ children }: MyPageLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>({ kind: 'loading' });
  // `내 리포트` 탭은 플래그가 켜졌을 때만 보인다. 주소로 들어오는 `/mypage/reports` 는 플래그와 상관없이 열린다(PRD 7.1).
  const reportsEnabled = useFeatureFlag(INDUSTRY_TREND_REPORT_SALE_FLAG);
  const menuItems = myPageMenuFor({ reports: reportsEnabled });

  useEffect(() => {
    if (!isSignedIn()) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [router, pathname]);

  useEffect(() => {
    if (!isSignedIn()) {
      return;
    }
    let active = true;
    // 생성 타입은 `{ data, status }` 로 감싼 모양이지만 httpClient 는 본문을 그대로 돌려준다.
    (getMyAccount() as unknown as Promise<SuccessResponseMyAccountResponse>)
      .then((body) => {
        if (!active) {
          return;
        }
        if (!body.data) {
          setState({ kind: 'error' });
          return;
        }
        // 기업 회원의 마이페이지는 비즈 오공고에 있다. 역할을 나열하지 않고 기업만 가려내는 이유는
        // 관리자도 오공고 회원이어서다 — 스크랩과 모집글 기록이 일반 회원과 같은 자리에 쌓이고,
        // 관리자 전용 마이페이지는 없다.
        if (body.data.role === 'COMPANY') {
          void goToBiz(BIZ_DASHBOARD_PATH);
          return;
        }
        setState({ kind: 'ready', account: body.data });
      })
      .catch(() => {
        // 401 이고 재발급도 실패했으면 `shared/api/reissue.ts` 가 이미 로그인 화면으로 보냈다.
        if (active) {
          setState({ kind: 'error' });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const account = state.kind === 'ready' ? state.account : undefined;
  const profile = account ? (account.profile ?? {}) : undefined;
  const isIndex = isMyPageIndex(pathname);
  const mobileHeader = myPageMobileHeaderOf(pathname);
  /** 지금 `내 리포트` 를 보고 있는지. */
  const onReports = pathname.startsWith('/mypage/reports');
  /**
   * `내 리포트`(렛츠커리어 구매 목록 iframe)를 마운트할지. 보고 있으면 당연히 마운트하고, 플래그가 켜졌으면 계정을 확인한
   * 일반 회원에게는 다른 탭에서도 미리 마운트해 숨은 채로 불러 둔다 — 탭을 눌렀을 때 흰 상자로 기다리지 않게(`MyReports` 주석).
   */
  const mountReports = onReports || (reportsEnabled && state.kind === 'ready');

  return (
    <main
      className={cn(
        'mx-auto w-full max-w-page-padded px-5 md:py-12',
        mobileHeader ? 'pb-12' : 'py-6',
      )}
    >
      <h1 className={cn('text-2xl font-bold text-gray-950', mobileHeader && 'hidden md:block')}>
        마이페이지
      </h1>
      {mobileHeader ? (
        <div className="-mx-5 mb-4 flex h-14 items-center gap-2 border-b border-gray-200 px-5 md:hidden">
          <Link href={mobileHeader.back} aria-label="뒤로" className="-ml-1 p-1 text-gray-900">
            <span aria-hidden="true" className="icon-[lucide--chevron-left] block h-6 w-6" />
          </Link>
          <p className="text-lg font-bold text-gray-950">{mobileHeader.title}</p>
        </div>
      ) : null}
      <div className={cn('mt-6', mobileHeader && 'hidden md:block')}>
        <MyPageTabs
          menuItems={menuItems}
          action={
            pathname === '/mypage/posts' ? (
              <Button asChild className="gap-1 whitespace-nowrap">
                <Link href="/mypage/posts/new">
                  <span aria-hidden="true" className="icon-[lucide--plus] block h-5 w-5" />새 모집글
                  작성하기
                </Link>
              </Button>
            ) : undefined
          }
        />
      </div>
      <div className={cn('flex flex-col md:mt-6 md:flex-row', !mobileHeader && 'mt-6')}>
        <div className={cn('mt-6 md:mt-0 md:hidden', !isIndex && 'hidden')}>
          <MyPageSidebar
            menuItems={menuItems}
            card={
              <MyPageProfileCard
                name={profile?.name}
                profileImageUrl={profile?.profileImageUrl}
                details={[
                  { label: '희망직무', value: profile?.wishJob },
                  { label: '희망기업', value: profile?.wishCompany },
                ]}
                editHref="/mypage/profile"
              />
            }
          />
        </div>
        <div className={cn('min-w-0 flex-1', isIndex && 'hidden md:block')}>
          {state.kind === 'error' ? (
            <p role="alert" className="text-sm text-error">
              내 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
            </p>
          ) : (
            children
          )}
          {mountReports ? <MyReports active={onReports} /> : null}
        </div>
      </div>
    </main>
  );
}
