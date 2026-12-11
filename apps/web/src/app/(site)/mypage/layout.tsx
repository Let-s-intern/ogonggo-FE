import type { ReactNode } from 'react';
import { MyPageLayout } from '@/views/mypage';

/**
 * `/mypage` 아래 모든 화면이 이 레이아웃을 공유한다. 껍데기는 `views/mypage` 가 그린다.
 */
export default function MyPageRouteLayout({ children }: { children: ReactNode }) {
  return <MyPageLayout>{children}</MyPageLayout>;
}
