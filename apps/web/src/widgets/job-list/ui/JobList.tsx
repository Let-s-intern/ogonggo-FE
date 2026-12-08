import { ListPublicJobsSort, enumOptions, httpClient } from '@ogonggo/api';
import type { PageInfo, SuccessResponsePageResponseUserJobSummaryResponse } from '@ogonggo/api';
import { JobCard } from '@/entities/job/ui/JobCard';
import type { JobSummary } from '@/entities/job/model/types';
import type { AdSlot } from '@/shared/ads/adPosting';
import { fetchAdPostings, toAdSlot } from '@/shared/ads/fetchAdPostings';
import type { CardImpressionSource } from '@/shared/analytics/contentEventQueue';
import { SearchResultBeacon } from '@/shared/search-log/SearchResultBeacon';
import { SearchResultClicks } from '@/shared/search-log/SearchResultClicks';
import { RememberListHref } from '@/shared/ui/ListReturnLink';
import { NumberedPagination } from '@/shared/ui/NumberedPagination';
import { SortToggle, type SortOption } from '@/shared/ui/SortToggle';
import { adJobFields } from '../lib/adPostings';
import { buildJobListHref, buildJobsApiUrl, pickKeyword, type JobListQuery } from '../lib/query';
import { JobFilterSidebar } from './JobFilterSidebar';
import { JobListPendingArea, JobListPendingProvider } from './JobListPending';
import { JobRoleChips } from './JobRoleChips';
import { SearchFilterBar } from './SearchFilterBar';

const SORT_OPTIONS: SortOption<ListPublicJobsSort>[] = enumOptions('JobSortType');

export type JobListProps = JobListQuery;

/**
 * `httpClient`는 파싱된 body를 그대로 반환한다(orval 목 mutator 컨벤션인 `{ data, status, headers }`로
 * 감싸지 않음) — 실제 런타임 값은 `listPublicJobs`가 감싸는 `data` 필드 하나
 * (`SuccessResponsePageResponseUserJobSummaryResponse`)와 같다. 요청 주소는 `buildJobsApiUrl`.
 */
const PAGE_SIZE = 12;

async function fetchJobPage(
  query: JobListQuery,
): Promise<{ items: JobSummary[]; pageInfo: PageInfo }> {
  const response = await httpClient<SuccessResponsePageResponseUserJobSummaryResponse>(
    buildJobsApiUrl(query, PAGE_SIZE),
  );

  return (
    response.data ?? {
      items: [],
      pageInfo: { pageNum: query.page, pageSize: PAGE_SIZE, totalElements: 0, totalPages: 0 },
    }
  );
}

/**
 * 첫 쪽 맨 위에 고정하는 광고 공고 칸(`JOB_LIST`, 리스트 상단 고정 공고, 계약 8·10절). 켜진 직무 탭마다 그 직무의 광고
 * 한 칸이고, `전체` 탭이면 직무 없이 받은 `전체` 탭 광고 한 칸이다(`adJobFields`). 직렬·채용 형태·지역·검색어 같은 다른
 * 조건과 상관없이 붙는다 — 탭 자리를 판 상품이다. 2쪽부터는 없다. 서버가 한 탭에 여럿을 주면 서버 순서의 첫 건만 쓴다.
 */
async function fetchListAds(query: JobListQuery): Promise<{ job: JobSummary; ad: AdSlot }[]> {
  if (query.page !== 1) {
    return [];
  }
  const fields = adJobFields(query);
  const perField = await Promise.all(
    fields.map((field) => fetchAdPostings('JOB_LIST', field ?? undefined)),
  );
  return perField
    .flatMap((postings) => {
      const first = postings.find((posting) => posting.job);
      return first?.job ? [{ ...first, job: first.job }] : [];
    })
    .map((posting, index) => ({ job: posting.job, ad: toAdSlot(posting, index + 1) }));
}

/**
 * 채용공고 목록을 카드로 렌더링한다. 빈 목록이면 빈 상태 문구를 보여준다.
 *
 * 첫 쪽은 광고 공고 칸이 맨 앞이다(`전체` 탭과 직무 탭). 같은 공고가 이 쪽의 일반 목록에도 있으면 일반 쪽에서 빼 두 번 보이지 않게 한다.
 * 광고가 없거나 받지 못하면 일반 목록 그대로다.
 */
export async function JobList(query: JobListProps) {
  // 검색어가 실제로 걸린 목록(`buildJobsApiUrl` 과 같은 판정)이 검색 결과다. 노출의 유입 경로를 가르고(PRD 5.5) 검색 기록을 남긴다.
  const keyword = pickKeyword(query.q);
  // 목록 조회 시간. 검색 기록의 응답 시간이다 — Next 서버에서 백엔드까지라 검색 쿼리 속도에 가깝다.
  const started = performance.now();
  const [{ items: pageItems, pageInfo, latencyMs }, ads] = await Promise.all([
    fetchJobPage(query).then((page) => ({
      ...page,
      latencyMs: Math.round(performance.now() - started),
    })),
    fetchListAds(query),
  ]);
  const adJobIds = new Set(ads.map(({ job }) => job.id));
  const items = pageItems.filter((job) => !adJobIds.has(job.id));
  const sort = (
    <SortToggle
      options={SORT_OPTIONS}
      current={query.sort}
      buildHref={(value) => buildJobListHref(query, { sort: value })}
    />
  );

  return (
    // lg 이상은 왼쪽 열(제목, 필터)과 오른쪽 열(칩·직무·정렬 줄, 카드, 쪽 번호)의 두 칸 그리드다.
    // 그 아래는 지금처럼 위에서 아래로 쌓는다.
    <JobListPendingProvider>
      <div className="flex w-full flex-col gap-4 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-8">
        {/* `buildJobListHref` 는 `page` 를 넘기지 않으면 1쪽으로 되돌린다. 보던 쪽을 기억하려면 같이 넘긴다. */}
        <RememberListHref kind="jobs" href={buildJobListHref(query, { page: query.page })} />
        {keyword ? (
          <SearchResultBeacon
            scope="jobs"
            q={keyword}
            resultCount={pageInfo.totalElements}
            latencyMs={latencyMs}
            sort={query.sort}
          />
        ) : null}
        {/* lg 이상에서는 `contents` 로 풀려 제목과 컨트롤 줄이 그리드 칸이 된다. */}
        <div className="flex flex-wrap items-center justify-between gap-4 lg:contents">
          {/* 모바일은 정렬을 제목 줄 오른쪽 끝에 둔다. 필터 뒤에 두면 혼자 한 줄을 차지한다. */}
          <div className="flex w-full items-center justify-between md:w-auto lg:col-start-1 lg:row-start-1">
            <h2 className="text-lg font-bold text-gray-900">전체 공고</h2>
            <div className="md:hidden">{sort}</div>
          </div>
          {/* 칩은 모바일에서도 한 줄을 다 쓰고(가로로 넘긴다) 그 아래에 검색·필터가 선다. md 는 그 아래에
            검색·필터와 정렬이 선다. lg 이상은 한 줄에 `칩 … 정렬` 이고 정렬이 오른쪽 끝이다. */}
          <div className="flex w-full flex-wrap items-center gap-2 lg:col-start-2 lg:row-start-1 lg:flex-nowrap">
            <JobRoleChips query={query} />
            <SearchFilterBar query={query} totalCount={pageInfo.totalElements} />
            {/* 한 줄이 넘치면 칩 줄(`min-w-0`, 가로 넘김)이 넘친 만큼을 받는다. 정렬은 줄어들지 않고 라벨도
              음절 사이에서 꺾이지 않는다. */}
            <div className="hidden whitespace-nowrap md:ml-auto md:block md:shrink-0">{sort}</div>
          </div>
        </div>
        {/* 목록을 내려도 필터가 화면에 남도록 붙인다. `self-start` 가 없으면 칸이 행 높이만큼 늘어나 붙을 자리가 없다.
          필터가 화면보다 길면(지역 칩까지 합치면 그렇다) 아래가 잘리지 않도록 이 칸 안에서 스크롤한다. */}
        <div className="hidden lg:sticky lg:top-6 lg:col-start-1 lg:row-start-2 lg:block lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
          <JobFilterSidebar query={query} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-2">
          <JobListPendingArea count={ads.length + items.length}>
            {ads.length + items.length === 0 ? (
              <p className="py-16 text-center text-sm text-gray-500">채용공고가 없습니다.</p>
            ) : (
              <SearchResultClicks scope="jobs" q={keyword} targetType="job" page={pageInfo.pageNum}>
                <JobListItems
                  ads={ads}
                  items={items}
                  pageNumber={pageInfo.pageNum}
                  impressionSource={keyword ? 'SEARCH' : 'LIST'}
                />
              </SearchResultClicks>
            )}
          </JobListPendingArea>
          <NumberedPagination
            pageInfo={pageInfo}
            buildHref={(page) => buildJobListHref(query, { page })}
          />
        </div>
      </div>
    </JobListPendingProvider>
  );
}

/**
 * `home.png`의 "전체 공고" 4열 그리드(3.4절) — `entities/job/ui/JobCard.tsx`를 그대로 써서
 * "인기 공고"(`widgets/popular-jobs`)와 완전히 같은 카드 디자인을 보장한다. lg 이상은 왼쪽에
 * 필터 열이 있어 시안(`docs/asset/v12 채용공고 상세/목록.webp`)대로 3열이다.
 */
function JobListItems({
  ads,
  items,
  pageNumber,
  impressionSource,
}: {
  ads: { job: JobSummary; ad: AdSlot }[];
  items: JobSummary[];
  pageNumber: number;
  impressionSource: CardImpressionSource;
}) {
  const cards: { job: JobSummary; ad?: AdSlot }[] = [...ads, ...items.map((job) => ({ job }))];
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 lg:grid-cols-3">
      {cards.map(({ job, ad }, index) => (
        <li
          key={ad ? `ad-${ad.adId}` : job.id}
          // 검색 결과의 카드 클릭이 읽는 자리(`SearchResultClicks`).
          data-search-target={job.id}
          data-search-position={index + 1}
        >
          <JobCard
            job={job}
            ad={ad}
            impressionSource={impressionSource}
            tracking={{
              listSource: 'main',
              listPosition: index + 1,
              pageNumber,
            }}
          />
        </li>
      ))}
    </ul>
  );
}
