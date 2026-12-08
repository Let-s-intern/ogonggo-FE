import { useSearchParams } from 'react-router';
import { Callout, DataTable, Pagination, Select, Toggle, type DataTableColumn } from '@ogonggo/ui';
import type { AdminBootcampSummaryResponse as AdminBootcampSummary } from '@ogonggo/api/src/admin';
import { listAllIds, useBootcampList, usePatchBootcamp } from '@/entities/content/api/useContent';
import { BootcampPriorityToggle } from '@/features/priority-exposed';
import { ProxyRegisterButton } from '@/features/proxy-registration';
import { BootcampDetailDialog } from '@/widgets/bootcamp-detail';
import { PageHeader } from '@/widgets/page-header';
import { BulkVisibilityBar, selectionColumn, useRowSelection } from '@/widgets/bulk-visibility';
import { UtmBasketBar, UtmLinksButton, useUtmBasket } from '@/widgets/utm-links';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import {
  BOOTCAMP_RECRUITMENT_STATUS_OPTIONS,
  RecruitmentStatusBadge,
  CONTENT_SORT_OPTIONS,
  CONTENT_SOURCE_OPTIONS,
  ContentSourceBadge,
  JOB_REVIEW_STATUS_OPTIONS,
  JobReviewStatusBadge,
  VISIBILITY_OPTIONS,
  ALL_FILTER_VALUE,
  withExplicitAll,
} from '@/shared/config/labels';
import { formatCount, formatDate } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';

/**
 * 부트캠프 목록.
 *
 * **칸과 필터를 채용공고와 같게 둔다.** 비즈니스 회원은 부트캠프도 올리므로 노출·등록 경로·검수
 * 상태가 똑같이 있다. 한쪽에만 칸을 빼 두면 같은 일을 하러 두 화면을 오갈 때 조작이 달라진다.
 *
 * 모집 상태(`BootcampStatus`)만 채용공고에 없는 칸이다. 노출 여부와 다른 것이라 함께 둔다 —
 * 모집이 끝난 과정을 지면에 남겨 둘 수도, 모집 중인데 내릴 수도 있다.
 */
export function BootcampListPage({
  fixedSource,
  title,
  detailBasePath = '/content/bootcamps',
}: {
  /**
   * 비즈니스 구역 목록(`/business/bootcamps`)이 넘긴다. 등록 경로를 비즈니스 등록으로 묶고 그 필터를 숨긴다
   * (2026-11-05 사용자). 채용공고 목록(`JobListPage`)과 같은 모양이다.
   */
  fixedSource?: 'COMPANY';
  /** 화면 제목. 없으면 `부트캠프`. */
  title?: string;
  /** 이 목록의 주소이자 상세의 앞부분. 모달의 `상세 화면으로 열기`·`내용 수정` 이 이 아래로 간다. */
  detailBasePath?: string;
} = {}) {
  const { get, page, setFilter, setPage } = useListQuery();
  /**
   * 행을 누르면 상세를 모달로 연다(2026-11-10 사용자). 열린 건은 `?bootcamp=<id>` 라 뒤로가기로 닫히고, 목록의
   * 페이지·필터는 그대로다.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = Number(searchParams.get('bootcamp')) || null;
  const openDetail = (id: number) => {
    const next = new URLSearchParams(window.location.search);
    next.set('bootcamp', String(id));
    setSearchParams(next);
  };
  const closeDetail = () => {
    const next = new URLSearchParams(window.location.search);
    next.delete('bootcamp');
    setSearchParams(next);
  };

  // 비즈니스 구역은 모집 중인 과정만 기본으로 본다. `전체` 를 고르면 주소에 `ALL` 이 남는다(2026-11-06 사용자).
  const statusParam = get('status', fixedSource ? 'RECRUITING' : '');

  const filters = {
    page,
    keyword: get('keyword'),
    status: statusParam === ALL_FILTER_VALUE ? '' : statusParam,
    visibility: get('visibility'),
    source: fixedSource ?? get('source'),
    reviewStatus: get('reviewStatus'),
    sort: get('sort', 'REGISTERED_AT'),
  };

  const { data, isPending, isError } = useBootcampList(filters);
  // 고른 행과 검색 결과 전체는 페이지를 넘겨도 남고 필터가 바뀌면 풀린다.
  const selection = useRowSelection(
    data?.items ?? [],
    JSON.stringify({ ...filters, page: undefined }),
  );
  // 검색을 바꿔도 남는, UTM 링크용으로 담아 둔 공고.
  const utmBasket = useUtmBasket();

  const columns: DataTableColumn<AdminBootcampSummary>[] = [
    selectionColumn<AdminBootcampSummary>(selection),
    { key: 'title', header: '과정명', render: (row) => row.title },
    { key: 'companyName', header: '운영사', width: 'w-40', render: (row) => row.companyName },
    // 비즈니스 구역 목록에서만 보인다. 공고를 올린 비즈니스 회원의 기관명과 담당자명(2026-12-08 사용자, 세로 두 줄).
    ...(fixedSource === 'COMPANY'
      ? [
          {
            key: 'owner',
            header: '비즈니스 회원',
            width: 'w-40',
            render: (row: AdminBootcampSummary) => (
              <div className="flex flex-col">
                <span className="text-gray-900">{row.ownerOrganizationName ?? '-'}</span>
                <span className="text-xs text-gray-500">{row.ownerManagerName ?? '-'}</span>
              </div>
            ),
          },
        ]
      : []),
    {
      key: 'visibility',
      header: '노출',
      width: 'w-32',
      render: (row) => <VisibilityToggle bootcamp={row} />,
    },
    // 비즈니스 구역 목록에서만 보인다. 기업회원 공고별 우선 노출(`features/priority-exposed`).
    ...(fixedSource === 'COMPANY'
      ? [
          {
            key: 'priorityExposed',
            header: '우선 노출',
            width: 'w-28',
            render: (row: AdminBootcampSummary) => <BootcampPriorityToggle bootcamp={row} />,
          },
        ]
      : []),
    {
      key: 'source',
      header: '등록 경로',
      width: 'w-32',
      render: (row) => (
        <ContentSourceBadge value={row.source} adminRegistered={row.adminRegistered} />
      ),
    },
    {
      key: 'reviewStatus',
      header: '검수',
      width: 'w-28',
      render: (row) => <JobReviewStatusBadge value={row.reviewStatus} />,
    },
    {
      key: 'status',
      header: '모집 상태',
      width: 'w-28',
      render: (row) => (
        <RecruitmentStatusBadge enumName="BootcampRecruitmentStatus" value={row.status} />
      ),
    },
    {
      key: 'viewCount',
      header: '조회 수',
      align: 'right',
      width: 'w-24',
      render: (row) => formatCount(row.viewCount),
    },
    {
      key: 'registeredAt',
      header: '등록일',
      width: 'w-32',
      render: (row) => formatDate(row.registeredAt),
    },
  ];

  return (
    <>
      <PageHeader
        title={title ?? '부트캠프'}
        // 비즈니스 목록에서만 기업회원 대신 올린다(#594).
        action={fixedSource === 'COMPANY' ? <ProxyRegisterButton kind="bootcamps" /> : undefined}
      />

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="과정명·운영사 검색"
        />
        <Select
          options={VISIBILITY_OPTIONS}
          value={filters.visibility}
          onChange={(event) => setFilter('visibility', event.target.value)}
          aria-label="노출 여부"
        />
        {fixedSource ? null : (
          <Select
            options={CONTENT_SOURCE_OPTIONS}
            value={filters.source}
            onChange={(event) => setFilter('source', event.target.value)}
            aria-label="등록 경로"
          />
        )}
        <Select
          options={JOB_REVIEW_STATUS_OPTIONS}
          value={filters.reviewStatus}
          onChange={(event) => setFilter('reviewStatus', event.target.value)}
          aria-label="검수 상태"
        />
        <Select
          options={
            fixedSource
              ? withExplicitAll(BOOTCAMP_RECRUITMENT_STATUS_OPTIONS)
              : BOOTCAMP_RECRUITMENT_STATUS_OPTIONS
          }
          value={statusParam}
          onChange={(event) => setFilter('status', event.target.value)}
          aria-label="모집 상태"
        />
        <Select
          options={CONTENT_SORT_OPTIONS}
          value={filters.sort}
          onChange={(event) => setFilter('sort', event.target.value)}
          className="ml-auto"
          aria-label="정렬"
        />
      </ListToolbar>

      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : (
        <>
          <UtmBasketBar kind="bootcamps" basket={utmBasket} />
          <BulkVisibilityBar
            kind="bootcamps"
            selection={selection}
            total={data?.pageInfo.totalElements ?? 0}
            loadAllIds={(limit) => listAllIds('bootcamps', filters, limit)}
            actions={
              <UtmLinksButton
                kind="bootcamps"
                postings={selection.selectedRows}
                allMatching={selection.allMatching}
                basket={utmBasket}
              />
            }
          />
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(row) => row.id}
            onRowClick={(row) => openDetail(row.id)}
            isLoading={isPending}
            emptyMessage="조건에 맞는 부트캠프가 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}
      {openId ? (
        <BootcampDetailDialog bootcampId={openId} listPath={detailBasePath} onClose={closeDetail} />
      ) : null}
    </>
  );
}

/**
 * 목록에서 바로 노출을 끄고 켠다. 채용공고 목록의 같은 컴포넌트와 동작이 같다.
 *
 * 클릭을 행에서 멈춘다. 행 전체가 상세로 가는 링크라 멈추지 않으면 토글을 누르는 순간 화면이
 * 넘어간다.
 */
function VisibilityToggle({ bootcamp }: { bootcamp: AdminBootcampSummary }) {
  const patchMutation = usePatchBootcamp(bootcamp.id);
  const visible = bootcamp.visibility === 'VISIBLE';

  return (
    // 라벨이 줄바꿈되면 행 높이가 들쭉날쭉해진다.
    <span className="whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
      <Toggle
        checked={visible}
        disabled={patchMutation.isPending}
        label={visible ? '노출' : '비노출'}
        onChange={(next) => patchMutation.mutate({ visibility: next ? 'VISIBLE' : 'HIDDEN' })}
      />
    </span>
  );
}
