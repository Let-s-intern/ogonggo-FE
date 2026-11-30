import Link from 'next/link';
import { Button } from '@ogonggo/ui';

/**
 * 표 아래 CTA 배너(목업 `작성한 사이드 프로젝트 스터디 모집글.png` 하단).
 *
 * 문구와 버튼이 `지원·신청 내역` 의 사이드·스터디 탭 배너와 같다. 그쪽
 * (`widgets/my-applications/ui/MyApplicationsCta.tsx`) 을 가져다 쓰지 않는 이유는 위젯이
 * 다른 위젯을 임포트하지 않기 때문이다(`widgets/README.md`). 그쪽은 탭마다 다른 세 벌을
 * 들고 있고 이쪽은 한 벌뿐이라, 한 곳으로 합치려면 탭 개념이 없는 이 화면까지 그 표를
 * 알아야 한다.
 */
export function MyPostsCta() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-blue-50 px-5 py-6 md:px-8 md:py-7">
      <div>
        <p className="text-lg font-bold text-gray-900">새로운 프로젝트를 시작해 보세요.</p>
        <p className="pt-1 text-sm text-gray-500">
          목표와 취향에 딱 맞는 든든한 커리어 메이트들을 만나보세요!
        </p>
      </div>
      {/* 모바일은 버튼 둘이 폭을 나눠 가져 글자가 꺾이지 않게 한다. */}
      <div className="flex w-full items-center gap-2 md:w-auto [&>*]:flex-1 [&>*]:whitespace-nowrap md:[&>*]:flex-none">
        <Button asChild>
          <Link href="/side-studies">모집글 보러가기</Link>
        </Button>
        <Button asChild variant="secondary" className="bg-white">
          <Link href="/mypage/posts/new">모집글 작성하기</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * 모바일 목록 맨 위의 작성 카드(`docs/asset/v10 mobile/작성한 모집글.png`). 모바일은 머리의
 * `새 모집글 작성하기` 와 표 아래 배너를 숨기고 이것 하나를 둔다. 시안 문구는 기업 공고
 * 문구("새로운 공고를 등록해 보세요")라 모집글에 맞게 고쳤다(2026-09-28, 사용자).
 */
export function MyPostsWriteCard() {
  return (
    <div className="rounded-xl bg-blue-50/60 p-4">
      <p className="text-base font-bold text-gray-900">새로운 모집글을 등록해 보세요.</p>
      <p className="pt-1 text-sm text-gray-500">
        사이드 프로젝트 · 스터디를 함께할 메이트를 모집할 수 있어요.
      </p>
      {/* 목록의 다른 작성 버튼(`모집글 쓰기`, `고민 올리기`)과 같이 작은 크기로 오른쪽에 둔다. 폭을 가득 채운
          기본 버튼은 아래 필터 줄의 36px 칩·드롭다운 옆에서 혼자 커 보였다. */}
      <div className="mt-3 flex justify-end">
        <Button size="sm" className="rounded-full px-4" asChild>
          <Link href="/mypage/posts/new">모집글 작성하기</Link>
        </Button>
      </div>
    </div>
  );
}
