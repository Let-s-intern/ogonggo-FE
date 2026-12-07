import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout, DataTable, Pagination, Select, type DataTableColumn } from '@ogonggo/ui';
import type { AdminSalesLeadSummaryResponse } from '@ogonggo/api/src/admin';
import {
  type SalesLeadListFilters,
  useAllSalesLeads,
  useSalesLeadList,
  useSalesLeadMemberCandidateCounts,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_MEMBER_STATUS_OPTIONS,
  SalesLeadMemberStatusBadge,
  SalesLeadStageBadge,
  isFollowUpDue,
  salesLeadDisplayName,
  salesLeadSourceLabel,
  todayInSeoul,
} from '@/entities/sales-lead/model/labels';
import { FollowUpChip } from '@/entities/sales-lead/ui/FollowUpChip';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { PageHeader } from '@/widgets/page-header';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { useListQuery } from '@/shared/lib/useListQuery';
import { SalesLeadCsvImportModal } from './SalesLeadCsvImportModal';

/**
 * 비즈니스 > 회원 > 리드(시안 ⑨, 백엔드 LC-3686). 회사-이름 단위 명부이고 행을 누르면 상세 모달(⑦)이 뜬다.
 * 단계별로 보는 것은 세일즈 보드(칸반)가 맡는다. 여기서는 단계를 칸 하나로만 보인다.
 *
 * 열린 리드는 `?lead=<id>` 에 둬서 뒤로가기로 닫히고 새로고침해도 남는다. 목록은 서버가 등록 역순으로 준다.
 * `오늘 팔로업` 칩은 세일즈 보드의 팔로업 보기로 간다. 보드는 리드 전체를 읽어 세므로 숫자가 이 페이지에 갇히지 않는다.
 *
 * `embedded` 는 회원·리드·고객사 탭(`SalesAccountsPage`) 안에 그릴 때 준다. 탭이 제목을 대신하므로 제목만 빼고
 * 추가·가져오기 버튼은 남긴다.
 */
export function SalesLeadListPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { get, page, setFilter, setPage } = useListQuery();
  const [, setSearchParams] = useSearchParams();
  /** 상세를 여닫는다. `setFilter` 와 달리 페이지를 1로 돌리지 않는다. */
  const setOpenLead = (salesLeadId: number | null) => {
    const next = new URLSearchParams(window.location.search);
    if (salesLeadId) next.set('lead', String(salesLeadId));
    else next.delete('lead');
    setSearchParams(next);
  };
  const [isAdding, setIsAdding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const filters: SalesLeadListFilters = {
    page,
    stage: '',
    keyword: get('keyword'),
    memberStatus: get('memberStatus'),
  };
  const openLeadId = Number(get('lead'));

  const { data, isPending, isError } = useSalesLeadList(filters);
  const { data: candidateCounts } = useSalesLeadMemberCandidateCounts();
  const rows = data?.items ?? [];
  const today = todayInSeoul();
  // 팔로업 수는 페이지가 아니라 리드 전체로 센다. 세일즈 보드와 같은 조회라 캐시를 함께 쓴다.
  const { data: allLeads } = useAllSalesLeads('');
  const dueCount = (allLeads ?? []).filter((lead) =>
    isFollowUpDue(lead.nextScheduledNote?.date, today),
  ).length;
  const overdueCount = (allLeads ?? []).filter(
    (lead) => lead.nextScheduledNote?.date && lead.nextScheduledNote.date < today,
  ).length;

  const columns: DataTableColumn<AdminSalesLeadSummaryResponse>[] = [
    {
      key: 'name',
      header: '회사 - 이름',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-gray-900">{salesLeadDisplayName(row)}</span>
          {row.title ? <span className="text-xs text-gray-500">{row.title}</span> : null}
        </div>
      ),
    },
    {
      key: 'stage',
      header: '단계',
      width: 'w-28',
      render: (row) => <SalesLeadStageBadge value={row.stage} />,
    },
    {
      key: 'source',
      header: '출처',
      width: 'w-32',
      render: (row) => salesLeadSourceLabel(row.source),
    },
    {
      key: 'manager',
      header: '담당자',
      width: 'w-24',
      render: (row) => row.manager?.name ?? '-',
    },
    {
      key: 'lastContactedDate',
      header: '마지막 컨택',
      width: 'w-32',
      render: (row) => row.lastContactedDate ?? '-',
    },
    {
      key: 'nextAction',
      header: '다음 일정',
      render: (row) =>
        row.nextScheduledNote ? (
          <span
            className={
              isFollowUpDue(row.nextScheduledNote.date, today)
                ? 'font-semibold text-red-500'
                : 'text-gray-900'
            }
          >
            {[row.nextScheduledNote.date, row.nextScheduledNote.content].filter(Boolean).join(' ')}
          </span>
        ) : (
          '-'
        ),
    },
    {
      key: 'memberStatus',
      header: '오공고 가입',
      width: 'w-36',
      render: (row) => <SalesLeadMemberStatusBadge value={row.memberStatus} />,
    },
  ];

  const candidateTotal =
    (candidateCounts?.candidate ?? 0) + (candidateCounts?.companyCandidate ?? 0);

  return (
    <>
      <PageHeader
        title={embedded ? undefined : '리드'}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setIsImporting(true)}>
              CSV 가져오기
            </Button>
            <Button onClick={() => setIsAdding(true)}>+ 리드 추가</Button>
          </div>
        }
      />

      {candidateTotal > 0 ? (
        <Callout tone="info" className="mb-4 flex items-center justify-between gap-3">
          <span>
            🔎 오공고 회원 후보가 확인을 기다려요 — 사람 후보 {candidateCounts?.candidate ?? 0}명 ·
            회사 후보 {candidateCounts?.companyCandidate ?? 0}명
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setFilter('memberStatus', 'CANDIDATE')}
          >
            확인하기
          </Button>
        </Callout>
      ) : null}

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="회사명·이름·연락처 검색"
        />
        <Select
          options={[{ value: '', label: '오공고 가입 전체' }, ...SALES_LEAD_MEMBER_STATUS_OPTIONS]}
          value={filters.memberStatus}
          onChange={(event) => setFilter('memberStatus', event.target.value)}
          aria-label="오공고 가입"
          className="h-9 w-44 text-sm"
        />
        <FollowUpChip
          dueCount={dueCount}
          overdueCount={overdueCount}
          href="/sales/board?view=list&followUp=1"
        />
      </ListToolbar>

      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => setOpenLead(row.id)}
            isLoading={isPending}
            emptyMessage="조건에 맞는 리드가 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog salesLeadId={openLeadId} onClose={() => setOpenLead(null)} />
      ) : null}
      {isAdding ? (
        <SalesLeadFormModal onClose={() => setIsAdding(false)} onSaved={setOpenLead} />
      ) : null}
      {isImporting ? <SalesLeadCsvImportModal onClose={() => setIsImporting(false)} /> : null}
    </>
  );
}
