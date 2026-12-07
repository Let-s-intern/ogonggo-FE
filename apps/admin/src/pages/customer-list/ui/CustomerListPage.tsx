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
import type { AdminCustomerSummaryResponse } from '@ogonggo/api/src/admin';
import {
  type CustomerListFilters,
  useCustomerFilterCounts,
  useCustomerList,
  useCustomerManagerOptions,
} from '@/entities/customer/api/useCustomers';
import {
  CUSTOMER_STAGE_OPTIONS,
  CustomerJoinedBadge,
  CustomerStageBadge,
  customerCategoryLabel,
  customerDealStatusLabel,
  customerSourceLabel,
} from '@/entities/customer/model/labels';
import { isFollowUpDue, todayInSeoul } from '@/entities/sales-lead/model/labels';
import { CustomerFormModal } from '@/features/customer-form';
import { CustomerDetailDialog } from '@/widgets/customer-detail';
import { PageHeader } from '@/widgets/page-header';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { formatCount } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';

/** 필터 칩. 한 번에 하나만 켜고, 주소에는 `view` 로 남긴다. 숫자는 서버의 filter-counts 가 센다. */
const VIEWS = [
  { value: '', label: '전체', count: 'total' },
  { value: 'joined', label: '오공고 가입', count: 'joined' },
  { value: 'notJoined', label: '미가입', count: 'notJoined' },
  { value: 'activeDeal', label: '진행 중 딜 있음', count: 'activeDeal' },
] as const;

/** 칩이 서버 필터로 바뀌는 방식. 불리언은 주소와 같이 `true`·`false` 글자로 둔다. */
type ViewFilter = Pick<CustomerListFilters, 'joined' | 'hasActiveDeal'>;
const ALL_VIEW: ViewFilter = { joined: '', hasActiveDeal: '' };
const VIEW_FILTERS: Record<string, ViewFilter> = {
  joined: { joined: 'true', hasActiveDeal: '' },
  notJoined: { joined: 'false', hasActiveDeal: '' },
  activeDeal: { joined: '', hasActiveDeal: 'true' },
};

/** 값이 정해진 드롭다운은 파란 값으로, 아니면 회색 라벨로 둔다. */
const SELECT_UNSET = 'text-gray-500';
const SELECT_SET = 'border-transparent bg-blue-50 font-semibold text-blue-500';

/** 같은 회사인지 가르는 값. 서버와 같은 규칙이라 `(주)롯데컬처웍스` 와 `롯데 컬처웍스` 가 같은 회사다. */
const companyKey = (row: AdminCustomerSummaryResponse) => normalizeCompanyName(row.companyName);

/** 회사명 순으로 정렬한다. 정렬은 안정이라 같은 회사 안에서는 서버가 준 순서가 남는다. */
const sortByCompany = (items: AdminCustomerSummaryResponse[]) =>
  [...items].sort((a, b) => companyKey(a).localeCompare(companyKey(b), 'ko'));

/**
 * 비즈니스 > 회원 > 고객사(백엔드 LC-3685). 한 행이 고객사 담당자 한 명이고 회사는 글자로만 있다.
 *
 * 칩 숫자는 검색어·담당자 조건에 맞는 고객사만 센다(서버 규칙). 칩으로 고른 가입·딜 조건은 숫자에 들어가지 않아
 * 칩을 바꿔도 다른 칩의 숫자는 그대로다.
 *
 * 서버가 회사 순서를 정하지 않아 정렬은 현재 페이지 안에서만 한다. 페이지를 넘나드는 같은 회사는 붙지 않는다.
 * 앞 행과 같은 회사인 행은 회사명을 흐리게 해 한 회사의 담당자들이 묶여 보이게 한다.
 *
 * `embedded` 는 회원·리드·고객사 탭(`SalesAccountsPage`) 안에 그릴 때 준다. 탭이 제목을 대신하므로 제목만 빼고
 * 추가 버튼은 남긴다.
 */
export function CustomerListPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { get, page, setFilter, setPage } = useListQuery();
  const [, setSearchParams] = useSearchParams();
  /** 상세를 여닫는다. `setFilter` 와 달리 페이지를 1로 돌리지 않는다. */
  const setOpenCustomer = (customerId: number | null) => {
    const next = new URLSearchParams(window.location.search);
    if (customerId) next.set('customer', String(customerId));
    else next.delete('customer');
    setSearchParams(next);
  };
  const [isAdding, setIsAdding] = useState(false);

  // 주소에 모르는 값이 있으면 전체로 본다.
  const viewFilter = VIEW_FILTERS[get('view')];
  const view = viewFilter ? get('view') : '';
  const filters: CustomerListFilters = {
    page,
    keyword: get('keyword'),
    managerUserId: get('managerUserId'),
    stage: get('stage'),
    ...(viewFilter ?? ALL_VIEW),
  };

  const openCustomerId = Number(get('customer'));

  const { data, isPending, isError } = useCustomerList(filters);
  const { data: counts } = useCustomerFilterCounts({
    keyword: filters.keyword,
    managerUserId: filters.managerUserId,
  });
  const { data: managerOptions } = useCustomerManagerOptions();
  const rows = sortByCompany(data?.items ?? []);
  const today = todayInSeoul();
  const repeatedIds = new Set(
    rows
      .filter((row, index) => index > 0 && companyKey(row) === companyKey(rows[index - 1]!))
      .map((row) => row.id),
  );

  const columns: DataTableColumn<AdminCustomerSummaryResponse>[] = [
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
    {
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
    },
    {
      key: 'source',
      header: '유입 경로',
      width: 'w-28',
      render: (row) => customerSourceLabel(row.source),
    },
    {
      key: 'category',
      header: '카테고리',
      width: 'w-28',
      render: (row) => customerCategoryLabel(row.category),
    },
    {
      key: 'manager',
      header: '담당자',
      width: 'w-24',
      render: (row) => row.manager?.name ?? '-',
    },
    {
      key: 'stage',
      header: '단계',
      width: 'w-36',
      render: (row) => <CustomerStageBadge value={row.stage} />,
    },
    {
      key: 'joined',
      header: '오공고 가입',
      width: 'w-28',
      render: (row) => <CustomerJoinedBadge joined={row.joined} />,
    },
    {
      key: 'activeDeal',
      header: '진행 중 딜',
      render: (row) =>
        row.latestActiveDeal ? (
          <div className="flex flex-col">
            <span className="text-gray-900">{row.latestActiveDeal.recruitmentTitle}</span>
            <span className="text-xs text-gray-500">
              {customerDealStatusLabel(row.latestActiveDeal.status)} · 총 {row.activeDealCount}건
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
    {
      key: 'lastContactedDate',
      header: '마지막 연락일',
      width: 'w-32',
      render: (row) => row.lastContactedDate ?? '-',
    },
    {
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
    },
  ];

  return (
    <>
      <PageHeader
        title={embedded ? undefined : '고객사'}
        action={<Button onClick={() => setIsAdding(true)}>+ 고객사 추가</Button>}
      />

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

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="회사명·이름·이메일·전화번호 검색"
        />
        <Select
          options={[{ value: '', label: '담당자' }, ...(managerOptions ?? [])]}
          value={filters.managerUserId}
          onChange={(event) => setFilter('managerUserId', event.target.value)}
          aria-label="담당자"
          className={`h-9 w-36 text-sm ${filters.managerUserId ? SELECT_SET : SELECT_UNSET}`}
        />
        <Select
          options={[{ value: '', label: '단계' }, ...CUSTOMER_STAGE_OPTIONS]}
          value={filters.stage}
          onChange={(event) => setFilter('stage', event.target.value)}
          aria-label="단계"
          className={`h-9 w-36 text-sm ${filters.stage ? SELECT_SET : SELECT_UNSET}`}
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
            onRowClick={(row) => setOpenCustomer(row.id)}
            isLoading={isPending}
            emptyMessage="조건에 맞는 고객사가 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      {Number.isInteger(openCustomerId) && openCustomerId > 0 ? (
        <CustomerDetailDialog
          customerId={openCustomerId}
          onClose={() => setOpenCustomer(null)}
          onOpenCustomer={setOpenCustomer}
        />
      ) : null}
      {isAdding ? (
        <CustomerFormModal onClose={() => setIsAdding(false)} onSaved={setOpenCustomer} />
      ) : null}
    </>
  );
}
