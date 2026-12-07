import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Button,
  Callout,
  Chip,
  ConfirmDelete,
  DataTable,
  Pagination,
  Select,
  cn,
  type DataTableColumn,
} from '@ogonggo/ui';
import type {
  AdminSalesLeadFilterCountResponse,
  AdminSalesLeadSummaryResponse,
} from '@ogonggo/api/src/admin';
import {
  MAX_SALES_LEADS_PER_DELETE,
  type SalesLeadListFilters,
  useDeleteSalesLeads,
  useSalesLeadFilterCounts,
  useSalesLeadList,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_MEMBER_STATUS_OPTIONS,
  SalesLeadJoinedBadge,
  SalesLeadMemberStatusBadge,
  isFollowUpDue,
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
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { formatCount } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';
import { ClampText } from '@/shared/ui/ClampText';
import { SalesLeadCsvImportModal } from './SalesLeadCsvImportModal';
import { UnlinkedMembersSection } from './UnlinkedMembersSection';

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
 * 열은 두 탭이 같다. 상세를 열지 않아도 될 만큼 목록 응답의 값을 모두 보인다. 열이 많아 표가 가로로 스크롤하고 `회사 - 이름`
 * 열은 왼쪽에 고정한다. 긴 글은 두 줄로 자르고 마우스를 올리면 전체가 보인다. 없는 값은 서버가 `null` 로 주고(생성 타입은
 * `undefined` 만 적는다) 둘 다 `-` 로 쓴다.
 *
 * CSV 가져오기는 두 탭에 다 있다. 연 탭의 구분이 가져오기 화면의 `가져올 구분` 기본값이다.
 *
 * 여러 개 골라 지우기(PRD 목표 12)도 두 탭에 있다. 체크 칸은 고정 첫 열(`회사 - 이름`) 안에 두어 가로로 스크롤해도 보이고,
 * 머리줄의 체크는 이 페이지 행 전부다. 고른 행은 페이지를 넘겨도 남고 탭을 바꾸면 비운다. 체크 칸 클릭은 행 클릭(상세 열기)
 * 으로 올라가지 않는다. 지우기는 `ConfirmDelete`(문구를 쳐야 열림)에 건수·앞 10건·함께 일어나는 일을 적는다.
 *
 * 필터는 구분마다 다르다.
 * - 리드: 아직 영업 중인 상대라 회원 연결(후보 확인)과 팔로업으로 거른다. 리드에 없는 비즈니스 회원을 접힌 영역에서 골라
 *   리드로 더한다(`UnlinkedMembersSection`). `오늘 팔로업` 칩은 세일즈 보드의 팔로업 보기로 간다.
 *   보드는 리드 전체를 읽어 세므로 숫자가 이 페이지에 갇히지 않는다.
 * - 고객사: 거래가 생긴 상대라 가입·딜 칩과 담당자로 거른다. 칩 숫자는 구분·단계·검색어·담당자 조건에 맞는 행만 센다(서버
 *   규칙). 칩으로 고른 가입·딜 조건은 숫자에 들어가지 않아 칩을 바꿔도 다른 칩의 숫자는 그대로다. 한 회사의 담당자 여럿이
 *   흔해, 현재 페이지 안에서 회사명 순으로 놓고 앞 행과 같은 회사면 회사명을 흐리게 한다. 서버가 회사 순서를 정하지 않아
 *   페이지를 넘나드는 같은 회사는 붙지 않는다.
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
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  // 두 탭이 한 컴포넌트를 나눠 쓸 수 있어 고른 행을 구분과 함께 둔다. 다른 구분의 것은 비어 있는 것으로 본다.
  const [selection, setSelection] = useState<{ kind: SalesLeadKind; rows: Map<number, Row> }>({
    kind,
    rows: new Map(),
  });
  const selected = selection.kind === kind ? selection.rows : new Map<number, Row>();
  const removeMany = useDeleteSalesLeads();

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

  const updateSelected = (change: (next: Map<number, Row>) => void) => {
    const next = new Map(selected);
    change(next);
    setSelection({ kind, rows: next });
  };
  const pageAllSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const select = {
    isSelected: (row: Row) => selected.has(row.id),
    toggle: (row: Row) =>
      updateSelected((next) => (next.has(row.id) ? next.delete(row.id) : next.set(row.id, row))),
    pageAllSelected,
    togglePage: () =>
      updateSelected((next) => {
        for (const row of rows) {
          if (pageAllSelected) next.delete(row.id);
          else next.set(row.id, row);
        }
      }),
  };
  const columns = salesLeadColumns(stageOptions ?? [], today, repeatedIds, select);
  const selectedRows = [...selected.values()];

  return (
    <>
      <PageHeader
        title={embedded ? undefined : kindLabel}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setIsImporting(true)}>
              CSV 가져오기
            </Button>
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
        <>
          <MemberCandidateCallout
            counts={counts}
            onCheck={() => setFilter('memberStatus', 'CANDIDATE')}
          />
          <UnlinkedMembersSection onOpenLead={setOpenLead} />
        </>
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

      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pb-3 text-sm">
          <span className="font-semibold text-gray-900">{formatCount(selected.size)}건 고름</span>
          <Button size="sm" variant="ghost" onClick={() => setSelection({ kind, rows: new Map() })}>
            고르기 풀기
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="border-red-200 text-error"
            disabled={selected.size > MAX_SALES_LEADS_PER_DELETE}
            onClick={() => {
              removeMany.reset();
              setIsConfirmingDelete(true);
            }}
          >
            선택 삭제
          </Button>
          {selected.size > MAX_SALES_LEADS_PER_DELETE ? (
            <span className="text-xs text-error">
              한 번에 {formatCount(MAX_SALES_LEADS_PER_DELETE)}건까지 지울 수 있어요.
            </span>
          ) : null}
        </div>
      ) : null}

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
            wide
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
      {isImporting ? (
        <SalesLeadCsvImportModal defaultKind={kind} onClose={() => setIsImporting(false)} />
      ) : null}
      <ConfirmDelete
        open={isConfirmingDelete}
        targetName={`${kindLabel} ${formatCount(selectedRows.length)}건`}
        description={<BulkDeleteWarning rows={selectedRows} />}
        isDeleting={removeMany.isPending}
        errorMessage={
          removeMany.isError
            ? (serverErrorMessage(removeMany.error) ??
              '지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
            : undefined
        }
        onClose={() => setIsConfirmingDelete(false)}
        onConfirm={() =>
          removeMany.mutate(
            selectedRows.map((row) => row.id),
            {
              onSuccess: () => {
                setIsConfirmingDelete(false);
                setSelection({ kind, rows: new Map() });
              },
            },
          )
        }
      />
    </>
  );
}

/** 경고에 이름을 적는 행 수. 나머지는 `외 N건` 이다. */
const WARNING_NAME_COUNT = 10;

/**
 * 여러 건 삭제 경고. 지울 행 앞 10건의 `회사 - 이름`, 함께 일어나는 일, 진행 중 딜이 있는 행 수. 되돌릴 수 없다는 말은
 * `ConfirmDelete` 가 이미 적는다. 진행 중 딜은 광고 계약이라
 * 행을 지워도 계약은 남지만, 챙기던 거래의 상대가 목록에서 사라지므로 따로 알린다.
 */
function BulkDeleteWarning({ rows }: { rows: Row[] }) {
  const withDeal = rows.filter((row) => row.activeDealCount > 0).length;
  const rest = rows.length - WARNING_NAME_COUNT;
  return (
    <div className="flex flex-col gap-2">
      <ul className="list-disc pl-5">
        {rows.slice(0, WARNING_NAME_COUNT).map((row) => (
          <li key={row.id}>{salesLeadDisplayName(row)}</li>
        ))}
        {rest > 0 ? <li className="list-none">외 {formatCount(rest)}건</li> : null}
      </ul>
      <ul className="list-disc pl-5">
        <li>연결한 오공고 회원과의 연결이 끊겨요.</li>
        <li>타임라인 메모와 추가 연락수단이 목록·상세에서 사라져요.</li>
      </ul>
      {withDeal > 0 ? (
        <p className="font-semibold">
          진행 중 딜(신청·협의 중 광고 계약)이 있는 행이 {formatCount(withDeal)}건 있어요.
        </p>
      ) : null}
    </div>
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
  categoryOptionId: '',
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

/** 칸 안 둘째 줄의 작은 회색 글. */
const sub = (text: string) => <span className="text-xs text-gray-500">{text}</span>;

/** 행 고르기. 체크 칸은 고정 첫 열에 들어간다. */
interface RowSelect {
  isSelected: (row: Row) => boolean;
  toggle: (row: Row) => void;
  pageAllSelected: boolean;
  togglePage: () => void;
}

/**
 * 체크 칸. 칸을 둘러싼 넓은 영역을 눌러도 고르고, 클릭이 행으로 올라가 상세가 열리지 않게 막는다.
 */
function SelectBox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label
      className="-my-3 -ml-4 flex cursor-pointer items-center self-stretch py-3 pr-2 pl-4"
      onClick={(event) => event.stopPropagation()}
    >
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={onChange}
        className="size-4 cursor-pointer"
      />
    </label>
  );
}

/**
 * 리드·고객사 두 탭이 같이 쓰는 열. `repeatedIds` 는 앞 행과 같은 회사라 회사명을 흐리게 할 행이다(고객사 탭만 채운다).
 */
function salesLeadColumns(
  stages: readonly SalesOption[],
  today: string,
  repeatedIds: ReadonlySet<number>,
  select: RowSelect,
): DataTableColumn<Row>[] {
  return [
    {
      key: 'name',
      header: (
        <span className="flex items-center">
          <SelectBox
            checked={select.pageAllSelected}
            onChange={select.togglePage}
            label="이 페이지 모두 고르기"
          />
          회사 - 이름
        </span>
      ),
      render: (row) => (
        <div className="flex items-stretch">
          <SelectBox
            checked={select.isSelected(row)}
            onChange={() => select.toggle(row)}
            label={`${salesLeadDisplayName(row)} 고르기`}
          />
          <div className="flex w-56 flex-col gap-0.5">
            {/* 회사명은 보통 굵기, 사람 이름은 칸반 카드처럼 굵게(2026-12-07 사용자 요청). */}
            <span
              title={salesLeadDisplayName(row)}
              className="line-clamp-2 font-normal break-words"
            >
              <span className={repeatedIds.has(row.id) ? 'text-gray-400' : 'text-gray-900'}>
                {row.companyName}
              </span>
              {row.name ? (
                <>
                  {' - '}
                  <b className="font-bold text-gray-900">{row.name}</b>
                </>
              ) : null}
            </span>
            {row.title ? (
              <span title={row.title} className="truncate text-xs text-gray-500">
                {row.title}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: '연락처',
      render: (row) => {
        const extra = row.additionalContacts ?? [];
        return row.email || row.phone || extra.length > 0 ? (
          <div className="flex w-56 flex-col gap-0.5">
            {row.email ? (
              <span title={row.email} className="truncate">
                {row.email}
              </span>
            ) : null}
            {row.phone ? sub(row.phone) : null}
            {/* 추가 연락수단은 `종류 값` 한 줄씩. 링크드인 주소 같은 긴 글이라 두 줄로 자르고, 띄어쓰기 없는 주소도 줄을 바꾼다. */}
            {extra.map((line, index) => (
              <ClampText
                key={index}
                text={`${line.channel.name} ${line.value}`}
                className="text-xs break-all text-gray-500"
              />
            ))}
          </div>
        ) : (
          '-'
        );
      },
    },
    {
      key: 'stage',
      header: '단계',
      render: (row) => <SalesStageBadge stage={row.stage} stages={stages} />,
    },
    {
      key: 'source',
      header: '첫 연락 수단',
      render: (row) => <ClampText text={row.source?.name} className="w-28" />,
    },
    {
      key: 'manager',
      header: '담당자',
      render: (row) => <ClampText text={row.manager?.name} className="w-24" />,
    },
    {
      key: 'category',
      header: '카테고리',
      render: (row) => <ClampText text={row.category?.name} className="w-28" />,
    },
    {
      key: 'lastContactedDate',
      header: '마지막 컨택',
      render: (row) => <span className="whitespace-nowrap">{row.lastContactedDate ?? '-'}</span>,
    },
    {
      key: 'nextScheduledNote',
      header: '다음 일정',
      render: (row) =>
        row.nextScheduledNote ? (
          <div
            className={cn(
              'flex w-56 flex-col gap-0.5',
              isFollowUpDue(row.nextScheduledNote.date, today)
                ? 'font-semibold text-red-500'
                : 'text-gray-900',
            )}
          >
            <span className="text-xs">{row.nextScheduledNote.date}</span>
            {row.nextScheduledNote.content ? (
              <ClampText text={row.nextScheduledNote.content} />
            ) : null}
          </div>
        ) : (
          '-'
        ),
    },
    {
      key: 'activeDeal',
      header: '진행 중 딜',
      render: (row) =>
        row.latestActiveDeal ? (
          <div className="flex w-56 flex-col gap-0.5">
            <ClampText text={row.latestActiveDeal.recruitmentTitle} className="text-gray-900" />
            {sub(
              `${salesLeadDealStatusLabel(row.latestActiveDeal.status)} · 총 ${row.activeDealCount}건`,
            )}
          </div>
        ) : (
          '-'
        ),
    },
    {
      key: 'totalPaymentAmount',
      header: '누적 거래액',
      align: 'right',
      render: (row) => (
        <span className="whitespace-nowrap">
          {row.totalPaymentAmount > 0 ? `${formatCount(row.totalPaymentAmount)}원` : '-'}
        </span>
      ),
    },
    {
      key: 'websiteUrl',
      header: '웹사이트',
      // 행을 누르면 상세가 열리므로 링크로 두지 않는다. 링크는 상세의 웹사이트 칸에 있다.
      render: (row) => <ClampText text={row.websiteUrl} className="w-48 break-all" />,
    },
    {
      key: 'joined',
      header: '오공고 가입',
      // 가입은 회사 기준(같은 회사명의 기업 회원), 회원 연결은 사람 기준이다. 두 탭이 같은 열이라 둘 다 보인다.
      render: (row) => (
        <div className="flex items-center gap-1 whitespace-nowrap">
          <SalesLeadJoinedBadge joined={row.joined} />
          <SalesLeadMemberStatusBadge value={row.memberStatus} />
        </div>
      ),
    },
    {
      key: 'registeredAt',
      header: '등록일',
      render: (row) => <span className="whitespace-nowrap">{row.registeredAt.slice(0, 10)}</span>,
    },
  ];
}
