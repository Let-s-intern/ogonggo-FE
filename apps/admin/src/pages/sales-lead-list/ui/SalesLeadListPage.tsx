import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Button,
  Callout,
  Chip,
  DataTable,
  Pagination,
  Select,
  type DataTableColumn,
} from '@ogonggo/ui';
import type {
  AdminSalesLeadFilterCountResponse,
  AdminSalesLeadSummaryResponse,
} from '@ogonggo/api/src/admin';
import {
  type SalesLeadListFilters,
  useSalesLeadFilterCounts,
  useSalesLeadList,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_MEMBER_STATUS_OPTIONS,
  SalesLeadJoinedBadge,
  SalesLeadMemberStatusBadge,
  isFollowUpDue,
  salesLeadCategoryLabel,
  salesLeadDealStatusLabel,
  salesLeadDisplayName,
  todayInSeoul,
} from '@/entities/sales-lead/model/labels';
import { type SalesBoardFilters, useSalesBoard } from '@/entities/sales-board/api/useSalesBoard';
import { FollowUpChip } from '@/entities/sales-lead/ui/FollowUpChip';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { type SalesOption, salesOptionChoices } from '@/entities/sales-option/model/options';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { PageHeader } from '@/widgets/page-header';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { formatCount } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';
import { SalesLeadCsvImportModal } from './SalesLeadCsvImportModal';

type SalesLeadKind = 'LEAD' | 'CUSTOMER';

/** 고객사 탭의 필터 칩. 한 번에 하나만 켜고, 주소에는 `view` 로 남긴다. 숫자는 서버의 filter-counts 가 센다. */
const VIEWS = [
  { value: '', label: '전체', count: 'total' },
  { value: 'joined', label: '오공고 가입', count: 'joined' },
  { value: 'notJoined', label: '미가입', count: 'notJoined' },
  { value: 'activeDeal', label: '진행 중 딜 있음', count: 'activeDeal' },
] as const;

/** 칩이 서버 필터로 바뀌는 방식. 불리언은 주소와 같이 `true`·`false` 글자로 둔다. */
type ViewFilter = Pick<SalesLeadListFilters, 'joined' | 'hasActiveDeal'>;
const ALL_VIEW: ViewFilter = { joined: '', hasActiveDeal: '' };
const VIEW_FILTERS: Record<string, ViewFilter> = {
  joined: { joined: 'true', hasActiveDeal: '' },
  notJoined: { joined: 'false', hasActiveDeal: '' },
  activeDeal: { joined: '', hasActiveDeal: 'true' },
};

/** 값이 정해진 드롭다운은 파란 값으로, 아니면 회색 라벨로 둔다. */
const SELECT_UNSET = 'text-gray-500';
const SELECT_SET = 'border-transparent bg-blue-50 font-semibold text-blue-500';

type Row = AdminSalesLeadSummaryResponse;

/** 같은 회사인지 가르는 값. 서버와 같은 규칙이라 `(주)롯데컬처웍스` 와 `롯데 컬처웍스` 가 같은 회사다. */
const companyKey = (row: Row) => normalizeCompanyName(row.companyName);

/** 회사명 순으로 정렬한다. 정렬은 안정이라 같은 회사 안에서는 서버가 준 순서가 남는다. */
const sortByCompany = (items: Row[]) =>
  [...items].sort((a, b) => companyKey(a).localeCompare(companyKey(b), 'ko'));

/**
 * 리드·고객사 목록(시안 ⑨). 리드와 고객사는 한 표(`kind`)라 같은 목록을 구분 조건만 달리해 쓴다. 한 행이 담당자 한 명이고
 * 회사는 글자로만 있다. 행을 누르면 상세 모달(⑦)이 뜬다. 단계별로 보는 것은 세일즈 보드(칸반)가 맡는다.
 *
 * 열린 행은 두 탭 모두 `?lead=<id>` 에 둬서 뒤로가기로 닫히고 새로고침해도 남는다. 목록은 서버가 등록 역순으로 준다.
 *
 * 구분마다 보는 것이 달라 열과 필터가 다르다.
 * - 리드: 아직 영업 중인 상대라 회원 연결(후보 확인)과 팔로업을 본다. `오늘 팔로업` 칩은 세일즈 보드의 팔로업 보기로 간다.
 *   보드는 리드 전체를 읽어 세므로 숫자가 이 페이지에 갇히지 않는다. CSV 가져오기는 리드를 모으는 일이라 이 탭에만 있다.
 * - 고객사: 거래가 생긴 상대라 가입·진행 중 딜·누적 거래액을 보고 가입·딜 칩과 담당자로 거른다. 칩 숫자는 구분·단계·
 *   검색어·담당자 조건에 맞는 행만 센다(서버 규칙). 칩으로 고른 가입·딜 조건은 숫자에 들어가지 않아 칩을 바꿔도 다른 칩의
 *   숫자는 그대로다. 한 회사의 담당자 여럿이 흔해, 현재 페이지 안에서 회사명 순으로 놓고 앞 행과 같은 회사면 회사명을 흐리게
 *   한다. 서버가 회사 순서를 정하지 않아 페이지를 넘나드는 같은 회사는 붙지 않는다.
 *
 * `embedded` 는 회원·리드·고객사 탭(`SalesAccountsPage`) 안에 그릴 때 준다. 탭이 제목을 대신하므로 제목만 빼고
 * 추가·가져오기 버튼은 남긴다.
 */
export function SalesLeadListPage({
  kind,
  embedded = false,
}: {
  kind: SalesLeadKind;
  embedded?: boolean;
}) {
  const isCustomer = kind === 'CUSTOMER';
  const kindLabel = isCustomer ? '고객사' : '리드';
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

  // 다른 구분의 조건은 화면에 칸이 없어 주소에 남아 있어도 걸지 않는다. 모르는 칩 값은 전체로 본다.
  const viewFilter = isCustomer ? VIEW_FILTERS[get('view')] : undefined;
  const view = viewFilter ? get('view') : '';
  const filters: SalesLeadListFilters = {
    page,
    kind,
    stageOptionId: get('stageOptionId'),
    keyword: get('keyword'),
    memberStatus: isCustomer ? '' : get('memberStatus'),
    managerUserId: isCustomer ? get('managerUserId') : '',
    ...(viewFilter ?? ALL_VIEW),
  };
  const openLeadId = Number(get('lead'));

  const { data, isPending, isError } = useSalesLeadList(filters);
  const { data: counts } = useSalesLeadFilterCounts({
    kind,
    stageOptionId: filters.stageOptionId,
    keyword: filters.keyword,
    managerUserId: filters.managerUserId,
  });
  const { data: stageOptions } = useSalesOptions('STAGE');
  const { data: managerOptions } = useSalesManagerOptions();
  const rows = isCustomer ? sortByCompany(data?.items ?? []) : (data?.items ?? []);
  const today = todayInSeoul();
  const repeatedIds = new Set(
    isCustomer
      ? rows
          .filter((row, index) => index > 0 && companyKey(row) === companyKey(rows[index - 1]!))
          .map((row) => row.id)
      : [],
  );

  const columns = isCustomer
    ? customerColumns(stageOptions ?? [], today, repeatedIds)
    : leadColumns(stageOptions ?? [], today);

  return (
    <>
      <PageHeader
        title={embedded ? undefined : kindLabel}
        action={
          <div className="flex gap-2">
            {isCustomer ? null : (
              <Button variant="secondary" onClick={() => setIsImporting(true)}>
                CSV 가져오기
              </Button>
            )}
            <Button onClick={() => setIsAdding(true)}>+ {kindLabel} 추가</Button>
          </div>
        }
      />

      {isCustomer ? (
        <div className="flex flex-wrap items-center gap-2 pb-3">
          {VIEWS.map((item) => (
            <Chip
              key={item.value}
              tone={view === item.value ? 'blue' : 'gray'}
              aria-pressed={view === item.value}
              onClick={() => setFilter('view', item.value)}
            >
              {item.label} {counts ? formatCount(counts[item.count]) : ''}
            </Chip>
          ))}
        </div>
      ) : (
        <MemberCandidateCallout
          counts={counts}
          onCheck={() => setFilter('memberStatus', 'CANDIDATE')}
        />
      )}

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="회사명·이름·이메일·전화번호 검색"
        />
        {isCustomer ? (
          <Select
            options={[{ value: '', label: '담당자' }, ...(managerOptions ?? [])]}
            value={filters.managerUserId}
            onChange={(event) => setFilter('managerUserId', event.target.value)}
            aria-label="담당자"
            className={`h-9 w-36 text-sm ${filters.managerUserId ? SELECT_SET : SELECT_UNSET}`}
          />
        ) : null}
        <Select
          options={[{ value: '', label: '단계' }, ...salesOptionChoices(stageOptions ?? [])]}
          value={filters.stageOptionId}
          onChange={(event) => setFilter('stageOptionId', event.target.value)}
          aria-label="단계"
          className={`h-9 w-36 text-sm ${filters.stageOptionId ? SELECT_SET : SELECT_UNSET}`}
        />
        {isCustomer ? null : (
          <>
            <Select
              options={[{ value: '', label: '오공고 가입' }, ...SALES_LEAD_MEMBER_STATUS_OPTIONS]}
              value={filters.memberStatus}
              onChange={(event) => setFilter('memberStatus', event.target.value)}
              aria-label="오공고 가입"
              className={`h-9 w-44 text-sm ${filters.memberStatus ? SELECT_SET : SELECT_UNSET}`}
            />
            <LeadFollowUpChip />
          </>
        )}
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
            emptyMessage={`조건에 맞는 ${kindLabel}가 없습니다.`}
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog
          salesLeadId={openLeadId}
          onClose={() => setOpenLead(null)}
          onOpenLead={setOpenLead}
        />
      ) : null}
      {isAdding ? (
        // 탭의 구분으로 채워 연다. 고객사 탭에서 추가하면 고객사가 된다.
        <SalesLeadFormModal
          initialValues={{ kind }}
          onClose={() => setIsAdding(false)}
          onSaved={setOpenLead}
        />
      ) : null}
      {isImporting ? <SalesLeadCsvImportModal onClose={() => setIsImporting(false)} /> : null}
    </>
  );
}

/** 회원 후보 안내. 숫자는 목록과 같은 구분·단계·검색어 조건으로 센 것이라 `확인하기` 뒤 보이는 행과 맞는다. */
function MemberCandidateCallout({
  counts,
  onCheck,
}: {
  counts: AdminSalesLeadFilterCountResponse | undefined;
  onCheck: () => void;
}) {
  const candidate = counts?.candidate ?? 0;
  const companyCandidate = counts?.companyCandidate ?? 0;
  if (candidate + companyCandidate === 0) return null;
  return (
    <Callout tone="info" className="mb-4 flex items-center justify-between gap-3">
      <span>
        오공고 회원 후보가 확인을 기다려요 — 사람 후보 {candidate}명 · 회사 후보 {companyCandidate}
        명
      </span>
      <Button size="sm" variant="secondary" onClick={onCheck}>
        확인하기
      </Button>
    </Callout>
  );
}

/** 조건 없는 보드 카드. 세일즈 보드를 필터 없이 열었을 때와 같은 값이라 같은 캐시를 쓴다. */
const ALL_BOARD_CARDS: SalesBoardFilters = {
  kind: '',
  stageOptionId: '',
  sourceOptionId: '',
  managerUserId: '',
  quarter: '',
  keyword: '',
};

/**
 * 리드 탭의 `오늘 팔로업` 칩. 팔로업 수는 페이지가 아니라 세일즈 보드 전체로 센다. 칩이 보드의 팔로업 보기로 가므로 그
 * 보기와 같은 조회(조건 없는 보드 카드)를 쓰고 캐시도 함께 쓴다. 보드는 리드와 고객사를 함께 보여 숫자에 고객사도 든다.
 * 전체를 읽는 조회라 고객사 탭에서는 부르지 않도록 칩만 따로 둔다.
 */
function LeadFollowUpChip() {
  const today = todayInSeoul();
  const { data: board } = useSalesBoard(ALL_BOARD_CARDS);
  const cards = board?.cards ?? [];
  const dueCount = cards.filter((card) => isFollowUpDue(card.scheduledNote?.date, today)).length;
  const overdueCount = cards.filter(
    (card) => card.scheduledNote?.date && card.scheduledNote.date < today,
  ).length;
  return (
    <FollowUpChip
      dueCount={dueCount}
      overdueCount={overdueCount}
      href="/sales/board?view=list&followUp=1"
    />
  );
}

/** 이메일과 전화. 둘 다 없으면 `-`. 그 밖의 연락처(`contact`)는 링크드인 주소 같은 긴 글이라 상세에서만 보인다. */
const contactColumn: DataTableColumn<Row> = {
  key: 'contact',
  header: '이메일 · 전화',
  render: (row) =>
    row.email || row.phone ? (
      <div className="flex flex-col">
        {row.email ? <span className="text-gray-900">{row.email}</span> : null}
        {row.phone ? <span className="text-xs text-gray-500">{row.phone}</span> : null}
      </div>
    ) : (
      '-'
    ),
};

const sourceColumn: DataTableColumn<Row> = {
  key: 'source',
  header: '출처',
  width: 'w-28',
  render: (row) => row.source?.name ?? '-',
};

const managerColumn: DataTableColumn<Row> = {
  key: 'manager',
  header: '담당자',
  width: 'w-24',
  render: (row) => row.manager?.name ?? '-',
};

const lastContactedColumn: DataTableColumn<Row> = {
  key: 'lastContactedDate',
  header: '마지막 컨택',
  width: 'w-32',
  render: (row) => row.lastContactedDate ?? '-',
};

const stageColumn = (stages: readonly SalesOption[], width: string): DataTableColumn<Row> => ({
  key: 'stage',
  header: '단계',
  width,
  render: (row) => <SalesStageBadge stage={row.stage} stages={stages} />,
});

const nextScheduledColumn = (today: string): DataTableColumn<Row> => ({
  key: 'nextScheduledNote',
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
});

function leadColumns(stages: readonly SalesOption[], today: string): DataTableColumn<Row>[] {
  return [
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
    contactColumn,
    stageColumn(stages, 'w-28'),
    sourceColumn,
    managerColumn,
    lastContactedColumn,
    nextScheduledColumn(today),
    {
      key: 'memberStatus',
      header: '오공고 가입',
      width: 'w-36',
      render: (row) => <SalesLeadMemberStatusBadge value={row.memberStatus} />,
    },
  ];
}

function customerColumns(
  stages: readonly SalesOption[],
  today: string,
  repeatedIds: ReadonlySet<number>,
): DataTableColumn<Row>[] {
  return [
    {
      key: 'companyName',
      header: '회사',
      render: (row) =>
        repeatedIds.has(row.id) ? (
          <span className="text-gray-400">{row.companyName}</span>
        ) : (
          <span className="font-semibold text-gray-900">{row.companyName}</span>
        ),
    },
    {
      key: 'name',
      header: '이름',
      render: (row) => (
        <div className="flex flex-col">
          <span className="text-gray-900">{row.name ?? '-'}</span>
          {row.title ? <span className="text-xs text-gray-500">{row.title}</span> : null}
        </div>
      ),
    },
    contactColumn,
    sourceColumn,
    {
      key: 'category',
      header: '카테고리',
      width: 'w-28',
      render: (row) => salesLeadCategoryLabel(row.category),
    },
    managerColumn,
    stageColumn(stages, 'w-36'),
    {
      key: 'joined',
      header: '오공고 가입',
      width: 'w-28',
      render: (row) => <SalesLeadJoinedBadge joined={row.joined} />,
    },
    {
      key: 'activeDeal',
      header: '진행 중 딜',
      render: (row) =>
        row.latestActiveDeal ? (
          <div className="flex flex-col">
            <span className="text-gray-900">{row.latestActiveDeal.recruitmentTitle}</span>
            <span className="text-xs text-gray-500">
              {salesLeadDealStatusLabel(row.latestActiveDeal.status)} · 총 {row.activeDealCount}건
            </span>
          </div>
        ) : (
          '-'
        ),
    },
    {
      key: 'totalPaymentAmount',
      header: '누적 거래액',
      align: 'right',
      width: 'w-32',
      render: (row) =>
        row.totalPaymentAmount > 0 ? `${formatCount(row.totalPaymentAmount)}원` : '-',
    },
    lastContactedColumn,
    nextScheduledColumn(today),
  ];
}
