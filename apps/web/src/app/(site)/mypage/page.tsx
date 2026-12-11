import { redirect } from 'next/navigation';
import { myPageHomeFor } from '@/widgets/mypage-sidebar';

/**
 * 마이페이지는 모바일도 데스크톱과 같이 상단 탭이라 따로 둘 첫 화면이 없다 — 첫 탭으로 보낸다.
 * 기업 회원은 그 탭에서 `MyPageLayout` 이 비즈 오공고로 보낸다.
 */
export default function Page() {
  redirect(myPageHomeFor());
}
