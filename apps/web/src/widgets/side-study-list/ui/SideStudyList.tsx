import { getRecruitmentPosts } from '@ogonggo/api';
import type {
  PageInfo,
  SuccessResponsePageResponseRecruitmentPostSummaryResponse,
} from '@ogonggo/api';
import type { SideStudySummary } from '@/entities/side-study/model/types';
import { SideStudyCard } from '@/entities/side-study/ui/SideStudyCard';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';
import { buildSideStudyListHref, TAB_KINDS, type SideStudyListQuery } from '../lib/query';
import { SideStudyListControls } from './SideStudyListControls';

export type SideStudyListProps = SideStudyListQuery;

/** 한 페이지 카드 수. 채용공고·부트캠프와 12로 통일한다. 백엔드 기본값(10)과 달라 보낸다. */
const PAGE_SIZE = 12;

/**
 * `getRecruitmentPosts`(`GET /api/v1/recruitment-posts`). 탭이 고른 구분은 `recruitmentTypes`
 * 배열 하나로 보내고, `전체` 탭은 생략한다. 정렬은 고른 값을 그대로 보낸다. 백엔드는 어느 정렬이든
 * 모집 중인 글을 먼저 두고 마감된 글을 뒤에 둔다(LC-3699).
 *
 * 언랩은 채용공고·부트캠프 목록과 같다. 생성 타입은 `{ data, status, headers }` 를 선언하지만
 * `httpClient` 는 응답 봉투를 그대로 준다.
 */
async function fetchSideStudyPage({
  page,
  tab,
  sort,
}: SideStudyListQuery): Promise<{ items: SideStudySummary[]; pageInfo: PageInfo }> {
  const kind = TAB_KINDS[tab];
  const response = (await getRecruitmentPosts({
    page: String(page),
    size: String(PAGE_SIZE),
    sort,
    ...(kind ? { recruitmentTypes: [kind] } : {}),
  })) as unknown as SuccessResponsePageResponseRecruitmentPostSummaryResponse;

  return (
    response.data ?? {
      items: [],
      pageInfo: { pageNum: page, pageSize: PAGE_SIZE, totalElements: 0, totalPages: 0 },
    }
  );
}

/**
 * 목록 본문 — 컨트롤 한 줄 + 카드 + 번호 페이지네이션. 데스크톱은 4열 카드 그리드, 모바일은
 * 항목 사이에 선을 긋는 한 줄 목록이다(`docs/asset/v14 사이드스터디 디자인 업데이트`).
 */
export async function SideStudyList(query: SideStudyListProps) {
  const { items, pageInfo } = await fetchSideStudyPage(query);

  return (
    <div className="flex w-full flex-col gap-6 md:gap-10">
      <SideStudyListControls query={query} />
      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">모집 중인 글이 없습니다.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 border-b border-gray-200 md:grid md:grid-cols-4 md:gap-5 md:divide-y-0 md:border-b-0">
          {items.map((sideStudy, index) => (
            <li key={sideStudy.id}>
              <SideStudyCard
                sideStudy={sideStudy}
                tracking={{ listPosition: index + 1, pageNumber: pageInfo.pageNum }}
              />
            </li>
          ))}
        </ul>
      )}
      <NumberedPagination
        pageInfo={pageInfo}
        buildHref={(page) => buildSideStudyListHref(query, { page })}
      />
    </div>
  );
}
