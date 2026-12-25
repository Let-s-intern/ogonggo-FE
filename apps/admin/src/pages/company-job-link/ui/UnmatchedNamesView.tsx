import { useState } from 'react';
import {
  ActionAlert,
  Button,
  Callout,
  DataTable,
  Pagination,
  type DataTableColumn,
} from '@ogonggo/ui';
import {
  useUnmatchedJobCompanyNames,
  type UnmatchedJobCompanyName,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { formatCount } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import { LinkCompanyDialog } from './LinkCompanyDialog';

export interface UnmatchedNamesViewProps {
  /** 이 회사명의 공고를 공고별 보기에서 연다. */
  onShowJobs: (companyName: string) => void;
}

/**
 * 회사명별 보기. 어느 기업관 회사에도 이어지지 않은 공고를 회사명으로 묶어 공고가 많은 순으로 보여 준다. 공고가 많은
 * 회사명부터 별칭으로 한 번에 잇는다. 한 회사명에 여러 계열사 공고가 섞였으면 `공고 보기` 로 가서 공고별로 잇는다.
 */
export function UnmatchedNamesView({ onShowJobs }: UnmatchedNamesViewProps) {
  const { get, page, setFilter, setPage } = useListQuery();
  const keyword = get('keyword');
  const { data, isPending, isError } = useUnmatchedJobCompanyNames({ page, keyword });
  const [target, setTarget] = useState<UnmatchedJobCompanyName | null>(null);
  const [alert, setAlert] = useState<{ message: string; nonce: number } | null>(null);

  const columns: DataTableColumn<UnmatchedJobCompanyName>[] = [
    { key: 'companyName', header: '공고 회사명', width: 'w-56', render: (row) => row.companyName },
    {
      key: 'jobCount',
      header: '공고 수',
      align: 'right',
      width: 'w-24',
      render: (row) => formatCount(row.jobCount),
    },
    {
      key: 'recruitingJobCount',
      header: '모집 중',
      align: 'right',
      width: 'w-24',
      render: (row) => formatCount(row.recruitingJobCount),
    },
    {
      key: 'sampleTitles',
      header: '최근 공고',
      render: (row) => (
        <ul className="flex flex-col gap-0.5 text-sm text-gray-600">
          {row.sampleTitles.map((title, index) => (
            <li key={`${index}-${title}`} className="line-clamp-1">
              {title}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: 'w-52',
      render: (row) => (
        <span className="flex justify-end gap-2 whitespace-nowrap">
          <Button size="sm" variant="ghost" onClick={() => onShowJobs(row.companyName)}>
            공고 보기
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setTarget(row)}>
            회사 연결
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
          value={keyword}
          onSubmit={(next) => setFilter('keyword', next)}
          placeholder="회사명 검색"
        />
        <span className="ml-auto text-sm text-gray-500">
          미연결 회사명 {formatCount(data?.pageInfo.totalElements ?? 0)}개
        </span>
      </ListToolbar>
      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(row) => row.companyName}
            isLoading={isPending}
            emptyMessage="연결되지 않은 회사명이 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}
      {target ? (
        <LinkCompanyDialog
          target={{ kind: 'name', companyName: target.companyName, jobCount: target.jobCount }}
          onClose={() => setTarget(null)}
          onDone={(message) => {
            setTarget(null);
            setAlert({ message, nonce: Date.now() });
          }}
        />
      ) : null}
    </>
  );
}
