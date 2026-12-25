import { useState } from 'react';
import { Link } from 'react-router';
import {
  ActionAlert,
  Badge,
  Button,
  Callout,
  Checkbox,
  DataTable,
  Pagination,
  Select,
  type DataTableColumn,
} from '@ogonggo/ui';
import {
  listCompanyLinkJobIds,
  useAssignJobsCompany,
  useCompanyLinkJobList,
  useUnlockJobCompany,
  type CompanyLinkJob,
  type CompanyLinkStatus,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import {
  CONTENT_SOURCE_OPTIONS,
  ContentSourceBadge,
  JOB_RECRUITMENT_STATUS_OPTIONS,
  RecruitmentStatusBadge,
} from '@/shared/config/labels';
import { formatCount, formatDate } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';
import { selectionColumn, useRowSelection } from '@/widgets/bulk-visibility';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import { LinkCompanyDialog, type LinkTarget } from './LinkCompanyDialog';

/** 일괄 지정 한 번에 보내는 공고 수 상한. 노출 일괄 변경과 같은 값으로 둔다. */
const MAX_IDS = 1000;

/** 서버 enum 카탈로그에 없는 조회 조건이라 문구를 여기 둔다(BE `JobCompanyLinkStatus`). */
const LINK_STATUS_OPTIONS: { value: CompanyLinkStatus; label: string }[] = [
  { value: 'UNLINKED', label: '연결 안 됨' },
  { value: 'EXCLUDED', label: '연결 안 함으로 고정' },
  { value: 'LINKED', label: '연결됨' },
];

const isLinkStatus = (value: string): value is CompanyLinkStatus =>
  LINK_STATUS_OPTIONS.some((option) => option.value === value);

/**
 * 공고별 보기. 기본은 어느 기업관 회사에도 이어지지 않은 공고(`UNLINKED`)다. 공고를 골라 회사에 잇거나, 기업관에 둘 필요가
 * 없는 공고를 연결 안 함으로 고정해 목록에서 뺀다. 연결 상태를 바꿔 보면 고정한 공고를 찾아 고정을 풀 수 있다.
 *
 * 한 건은 줄 끝의 `회사 연결` 로 바로 잇는다 — 전에는 한 건도 체크하고 아래 띠의 버튼을 눌러야 했다. 회사명을 누르면
 * 그 이름으로 검색해 같은 회사명의 공고만 모으고, 제목은 공고 상세를 새 탭으로 연다(고른 것이 풀리지 않게).
 */
export function UnlinkedJobsView() {
  const { get, page, setFilter, setPage } = useListQuery();
  const statusParam = get('companyLinkStatus', 'UNLINKED');
  const filters = {
    page,
    keyword: get('keyword'),
    companyLinkStatus: isLinkStatus(statusParam) ? statusParam : ('UNLINKED' as const),
    recruitmentStatus: get('recruitmentStatus'),
    source: get('source'),
  };
  const { data, isPending, isError } = useCompanyLinkJobList(filters);
  const items = data?.items ?? [];
  const total = data?.pageInfo.totalElements ?? 0;
  const selection = useRowSelection(items, JSON.stringify({ ...filters, page: undefined }));
  const exclude = useAssignJobsCompany();
  const [target, setTarget] = useState<LinkTarget | null>(null);
  const [alert, setAlert] = useState<{ message: string; nonce: number } | null>(null);
  const notify = (message: string) => setAlert({ message, nonce: Date.now() });

  const count = selection.allMatching ? Math.min(total, MAX_IDS) : selection.selected.size;
  const selectedIds = (): number[] | (() => Promise<number[]>) =>
    selection.allMatching ? () => listCompanyLinkJobIds(filters, MAX_IDS) : [...selection.selected];
  // 고른 공고의 회사명이 하나면 그 이름을 별칭으로 저장할 수 있다. 검색 결과 전체는 이름을 다 알 수 없어 뺀다.
  const names = new Set(selection.selectedRows.map((row) => row.companyName));
  const sharedName = !selection.allMatching && names.size === 1 ? [...names][0] : undefined;

  const columns: DataTableColumn<CompanyLinkJob>[] = [
    selectionColumn<CompanyLinkJob>(selection),
    {
      key: 'companyName',
      header: '공고 회사명',
      width: 'w-48',
      render: (row) =>
        row.companyName === filters.keyword ? (
          row.companyName
        ) : (
          <button
            type="button"
            title="이 회사명의 공고만 보기"
            onClick={() => setFilter('keyword', row.companyName)}
            className="text-left text-gray-900 underline-offset-2 hover:text-blue-600 hover:underline"
          >
            {row.companyName}
          </button>
        ),
    },
    {
      key: 'title',
      header: '제목',
      render: (row) => (
        <Link
          to={`/content/jobs/${row.id}`}
          target="_blank"
          rel="noreferrer"
          className="text-gray-900 underline-offset-2 hover:text-blue-600 hover:underline"
        >
          {row.title}
        </Link>
      ),
    },
    ...(filters.companyLinkStatus === 'UNLINKED'
      ? []
      : [
          {
            key: 'linkedCompany',
            header: '기업관 회사',
            width: 'w-56',
            render: (row: CompanyLinkJob) => <LinkedCompanyCell job={row} onDone={notify} />,
          },
        ]),
    {
      key: 'source',
      header: '등록 경로',
      width: 'w-32',
      render: (row) => (
        <ContentSourceBadge value={row.source} adminRegistered={row.adminRegistered} />
      ),
    },
    {
      key: 'recruitmentStatus',
      header: '모집 상태',
      width: 'w-28',
      render: (row) => (
        <RecruitmentStatusBadge enumName="JobRecruitmentStatus" value={row.recruitmentStatus} />
      ),
    },
    {
      key: 'registeredAt',
      header: '등록일',
      width: 'w-32',
      render: (row) => formatDate(row.registeredAt),
    },
    {
      key: 'actions',
      header: '',
      width: 'w-28',
      render: (row) => (
        <span className="flex justify-end">
          <Button
            size="sm"
            variant="secondary"
            className="whitespace-nowrap"
            onClick={() =>
              setTarget({ kind: 'jobs', ids: [row.id], count: 1, companyName: row.companyName })
            }
          >
            {row.linkedCompanyName ? '회사 변경' : '회사 연결'}
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      {alert ? (
        <ActionAlert message={alert.message} nonce={alert.nonce} onDismiss={() => setAlert(null)} />
      ) : null}

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="제목·회사명 검색"
        />
        <Select
          options={LINK_STATUS_OPTIONS}
          value={filters.companyLinkStatus}
          onChange={(event) =>
            setFilter(
              'companyLinkStatus',
              event.target.value === 'UNLINKED' ? '' : event.target.value,
            )
          }
          aria-label="기업관 연결 상태"
        />
        <Select
          options={JOB_RECRUITMENT_STATUS_OPTIONS}
          value={filters.recruitmentStatus}
          onChange={(event) => setFilter('recruitmentStatus', event.target.value)}
          aria-label="모집 상태"
        />
        <Select
          options={CONTENT_SOURCE_OPTIONS}
          value={filters.source}
          onChange={(event) => setFilter('source', event.target.value)}
          aria-label="등록 경로"
        />
      </ListToolbar>

      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 pb-3">
            <Checkbox
              checked={selection.allSelected}
              onChange={selection.toggleAll}
              label="이 페이지 전체 선택"
            />
            <span className="text-sm text-gray-500">
              전체 {formatCount(total)}건 ·{' '}
              {selection.allMatching
                ? total > MAX_IDS
                  ? `앞에서 ${formatCount(count)}건 선택`
                  : `검색 결과 전체 ${formatCount(count)}건 선택`
                : `${formatCount(count)}건 선택`}
            </span>
            {!selection.allMatching && total > selection.rowCount ? (
              <Button
                size="sm"
                variant="secondary"
                className="border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100"
                onClick={selection.selectAllMatching}
              >
                {total > MAX_IDS
                  ? `최대 ${MAX_IDS}건 선택`
                  : `검색 결과 전체 ${formatCount(total)}건 선택`}
              </Button>
            ) : null}
          </div>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(row) => row.id}
            isLoading={isPending}
            emptyMessage="조건에 맞는 공고가 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      {count > 0 ? (
        <div className="fixed bottom-6 left-[calc(50%+7rem-var(--assistant-width,0px)/2)] z-40 flex -translate-x-1/2 flex-col items-center gap-2">
          {exclude.isError ? (
            <Callout tone="error">
              {serverErrorMessage(exclude.error) ?? '연결 상태를 바꾸지 못했습니다.'}
            </Callout>
          ) : null}
          <div className="flex w-max items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-lg">
            <span className="text-sm font-medium text-gray-900">{formatCount(count)}건 선택</span>
            <Button size="sm" variant="ghost" onClick={selection.clear}>
              선택 해제
            </Button>
            <span aria-hidden="true" className="h-5 w-px bg-gray-200" />
            <Button
              size="sm"
              onClick={() =>
                setTarget({ kind: 'jobs', ids: selectedIds(), count, companyName: sharedName })
              }
            >
              기업관 회사 연결
            </Button>
            {filters.companyLinkStatus === 'EXCLUDED' ? null : (
              <Button
                size="sm"
                variant="secondary"
                disabled={exclude.isPending}
                onClick={() =>
                  exclude.mutate(
                    { ids: selectedIds(), companyId: null },
                    {
                      onSuccess: (changed) => {
                        selection.clear();
                        notify(`공고 ${formatCount(changed)}건을 연결 안 함으로 고정했습니다.`);
                      },
                    },
                  )
                }
              >
                연결 안 함으로 고정
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {target ? (
        <LinkCompanyDialog
          target={target}
          onClose={() => setTarget(null)}
          onDone={(message) => {
            setTarget(null);
            selection.clear();
            notify(message);
          }}
        />
      ) : null}
    </>
  );
}

/** 연결된 회사와 고정 여부. 고정한 공고는 고정을 풀어 자동 규칙으로 되돌릴 수 있다. */
function LinkedCompanyCell({
  job,
  onDone,
}: {
  job: CompanyLinkJob;
  onDone: (message: string) => void;
}) {
  const unlock = useUnlockJobCompany();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className={job.linkedCompanyName ? 'text-gray-900' : 'text-gray-400'}>
        {job.linkedCompanyName ?? '연결 안 함'}
      </span>
      {job.companyLocked ? (
        <>
          <Badge tone="neutral" className="px-2 py-0.5 text-xs">
            고정
          </Badge>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={unlock.isPending}
            onClick={() =>
              unlock.mutate(job.id, {
                onSuccess: () =>
                  onDone(`공고 ${job.id}의 고정을 풀었습니다. 자동 규칙으로 다시 정해집니다.`),
              })
            }
          >
            고정 해제
          </Button>
        </>
      ) : null}
      {unlock.isError ? (
        <span className="text-xs text-red-600">
          {serverErrorMessage(unlock.error) ?? '고정을 풀지 못했습니다.'}
        </span>
      ) : null}
    </span>
  );
}
