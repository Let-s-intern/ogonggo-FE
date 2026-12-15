import Link from 'next/link';
import { enumOptions, type GetRecruitmentPostsSort } from '@ogonggo/api';
import { Button, MenuItem } from '@ogonggo/ui';
import { SortToggle, type SortOption } from '@/shared/ui/SortToggle';
import {
  buildSideStudyListHref,
  SIDE_STUDY_TABS,
  type SideStudyListQuery,
  type SideStudyTab,
} from '../lib/query';

/** API 없음: 탭 세 개는 백엔드에 대응 파라미터가 없다 — 매핑은 `lib/query.ts`의 `TAB_KINDS`. */
const TAB_LABELS: Record<SideStudyTab, string> = {
  all: '전체',
  project: '사이드 프로젝트',
  study: '스터디',
};

const SORT_OPTIONS: SortOption<GetRecruitmentPostsSort>[] = enumOptions('RecruitmentPostSortType');

export interface SideStudyListControlsProps {
  query: SideStudyListQuery;
}

/**
 * `사이드스터디.png`의 카드 그리드 바로 위 한 줄 — 왼쪽에 탭 세 개, 오른쪽에 정렬 드롭다운과
 * `모집글 쓰기` 버튼(PRD 4.3). 탭과 정렬은 자바스크립트 없이 URL 쿼리 파라미터를 바꾸는 `<Link>`다
 * (부트캠프 목록과 같은 방식). 정렬 선택지는 백엔드 카탈로그(`RecruitmentPostSortType`) 그대로다.
 *
 * 탭 글자는 `BootcampListControls`와 같이 `MenuItem`이 그린다. v14 시안
 * (`docs/asset/v14 사이드스터디 디자인 업데이트`)은 밑줄 없이 현재 탭만 굵고 진하며 나머지는 옅은
 * 회색이라, 그 셋을 여기서 덮어쓴다. 모바일은 정렬과 `모집글 쓰기`가 탭 아래 오른쪽으로 내려간다(취준 고민의 `고민 올리기`와 같은 쪽).
 */
export function SideStudyListControls({ query }: SideStudyListControlsProps) {
  return (
    <div className="flex w-full flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
      <nav className="flex items-center gap-5" aria-label="모집글 종류">
        {SIDE_STUDY_TABS.map((tab) => (
          <Link
            key={tab}
            href={buildSideStudyListHref(query, { tab })}
            aria-current={tab === query.tab ? 'page' : undefined}
          >
            <MenuItem
              state={tab === query.tab ? 'current' : 'default'}
              className={
                tab === query.tab
                  ? 'border-transparent text-lg font-bold'
                  : 'text-lg text-gray-400 hover:text-gray-600'
              }
            >
              {TAB_LABELS[tab]}
            </MenuItem>
          </Link>
        ))}
      </nav>
      {/* 작성 화면은 마이페이지 안에 있다(`/mypage/posts/new`, v4 PRD 5 절). 이 목록에서 누르면
          `app/(site)/side-studies/@modal` 이 가로채 목록 위에 모달로 연다. 로그인 가드는 그
          모달(`SideStudyPostFormModal`)이 한다. */}
      <div className="flex items-center gap-2 self-end md:self-auto">
        <SortToggle
          options={SORT_OPTIONS}
          current={query.sort}
          buildHref={(sort) => buildSideStudyListHref(query, { sort })}
        />
        <Button size="sm" className="rounded-full px-4" asChild>
          <Link href="/mypage/posts/new">모집글 쓰기</Link>
        </Button>
      </div>
    </div>
  );
}
