import { useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Avatar,
  Button,
  Callout,
  DataTable,
  DescriptionList,
  Modal,
  Pagination,
  Select,
  cn,
} from '@ogonggo/ui';
import type { AdminCompanyMemberResponse } from '@ogonggo/api/src/admin';
import { useCompanyMemberList } from '@/entities/member/api/useMembers';
import { companyInfoItems, managerInfoItems } from '@/entities/member/model/companySignupInfo';
import { PageHeader } from '@/widgets/page-header';
import { ListToolbar, SearchBox } from '@/widgets/list-toolbar';
import {
  JOINED_WITHIN_OPTIONS,
  MEMBER_STATUS_OPTIONS,
  MemberStatusBadge,
} from '@/shared/config/labels';
import { formatDateTime } from '@/shared/lib/format';
import { useListQuery } from '@/shared/lib/useListQuery';
import { Popover } from '@/shared/ui/Popover';
import {
  DEFAULT_CHOICE,
  MEMBER_COLUMNS,
  isCustomized,
  isShown,
  setShown,
  type ColumnChoice,
  useColumnChoice,
} from '../model/columns';

/** 기본으로 보이는 칸 수. 이보다 많이 켜면 표를 가로로 스크롤한다. */
const DEFAULT_VISIBLE_COUNT = MEMBER_COLUMNS.filter((column) => !column.defaultHidden).length;

/**
 * 비즈니스 회원 목록. 일반 회원과 구성이 같고 칸만 다르다.
 *
 * 칸은 API(`AdminCompanyMemberResponse`) 가 주는 것만 둔다. 목 시절의 "사업자등록번호" 와
 * "등록 공고" 수는 응답에 없어 뺐고, 대신 계정을 알아볼 로그인 이메일을 둔다. 정렬 파라미터가
 * 없는 것과 행을 누르면 목록 응답을 모달로 보여 주는 것은 일반 회원 목록과 같다.
 *
 * 칸은 `숨기기` 창에서 골라 이 브라우저에 남긴다(`model/columns.tsx`). 기본 칸은 연락처를 찾는 데 필요한 것이고, 가입
 * 때 받은 기업·담당자 정보(LC-3526)와 마케팅 수신 동의는 켜야 보인다. 행을 눌러 여는 모달에는 모두 있다. 기본보다 많이
 * 켜면 표를 가로로 스크롤하고 ID 칸을 왼쪽에 고정한다.
 *
 * `embedded` 는 회원·리드·고객사 탭(`SalesAccountsPage`) 안에 그릴 때 준다. 탭이 제목을 대신하고 제목 줄에 버튼이
 * 없어 제목 줄을 통째로 뺀다.
 */
export function CompanyMemberListPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [selected, setSelected] = useState<AdminCompanyMemberResponse | null>(null);
  const { get, page, setFilter, setPage } = useListQuery();

  const filters = {
    page,
    keyword: get('keyword'),
    status: get('status'),
    joinedWithinDays: get('joinedWithinDays'),
  };

  const { data, isPending, isError } = useCompanyMemberList(filters);

  const [choice, setChoice] = useColumnChoice();
  const columns = MEMBER_COLUMNS.filter((column) => isShown(column, choice));

  return (
    <>
      {embedded ? null : <PageHeader title="비즈니스 회원" />}

      <ListToolbar>
        <SearchBox
          value={filters.keyword}
          onSubmit={(keyword) => setFilter('keyword', keyword)}
          placeholder="회사명·담당자·이메일 검색"
        />
        <Select
          options={MEMBER_STATUS_OPTIONS}
          value={filters.status}
          onChange={(event) => setFilter('status', event.target.value)}
          aria-label="상태"
        />
        <Select
          options={JOINED_WITHIN_OPTIONS}
          value={filters.joinedWithinDays}
          onChange={(event) => setFilter('joinedWithinDays', event.target.value)}
          aria-label="가입 기간"
        />
        <span className="flex-1" />
        <ColumnPicker choice={choice} onChange={setChoice} />
      </ListToolbar>

      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(row) => row.userId}
            onRowClick={setSelected}
            isLoading={isPending}
            wide={columns.length > DEFAULT_VISIBLE_COUNT}
            emptyMessage="조건에 맞는 회원이 없습니다."
          />
          <Pagination page={page} totalPages={data?.pageInfo.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      {selected ? <MemberModal member={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}

/** 응답에 없는 값은 `-` 로 둔다. 빈 칸은 값이 안 그려진 것과 구분되지 않는다. */
const orDash = (value: string | undefined) => value ?? '-';

/** 리드 표 뷰 막대(`ViewControls`)의 글자 버튼과 같은 모양. 숨긴 칸이 있으면 파랗게 둔다. */
function TextButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'h-7 rounded px-2 text-sm transition-colors hover:bg-gray-100',
        active ? 'text-blue-600' : 'text-gray-500',
      )}
    >
      {label}
    </button>
  );
}

/**
 * 표 위 `숨기기` 버튼과 그 아래 체크박스 창. 리드 표의 숨기기 창과 같은 모양이고 순서 바꾸기는 없다. 기본에서 바뀌었을
 * 때만 `기본값으로` 가 보인다. 이 브라우저의 칸만 바뀌어 리드 표의 초기화처럼 한 번 더 묻지 않는다.
 */
function ColumnPicker({
  choice,
  onChange,
}: {
  choice: ColumnChoice;
  onChange: (choice: ColumnChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const hiddenCount = MEMBER_COLUMNS.filter((column) => !isShown(column, choice)).length;
  return (
    <span className="inline-flex items-center gap-1">
      <span ref={anchor} className="inline-flex">
        <TextButton
          label={hiddenCount > 0 ? `숨김 ${hiddenCount}` : '숨기기'}
          active={hiddenCount > 0}
          onClick={() => setOpen((current) => !current)}
        />
      </span>
      {isCustomized(choice) ? (
        <TextButton label="기본값으로" onClick={() => onChange(DEFAULT_CHOICE)} />
      ) : null}
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)} className="w-72">
          <ColumnList choice={choice} onChange={onChange} />
        </Popover>
      ) : null}
    </span>
  );
}

function ColumnList({
  choice,
  onChange,
}: {
  choice: ColumnChoice;
  onChange: (choice: ColumnChoice) => void;
}) {
  return (
    <ul className="flex flex-col">
      <li className="px-1 pb-1 text-xs text-gray-500">표에 보일 칸</li>
      {MEMBER_COLUMNS.map((column) => {
        const shown = isShown(column, choice);
        return (
          <li key={column.key} className="flex items-center rounded px-1 py-1 hover:bg-gray-50">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={shown}
                disabled={column.fixed}
                onChange={() => onChange(setShown(choice, column, !shown))}
                className="size-4 accent-blue-600"
              />
              <span className="truncate">{column.header}</span>
              {column.fixed ? <span className="text-xs text-gray-400">고정</span> : null}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function MemberModal({
  member,
  onClose,
}: {
  member: AdminCompanyMemberResponse;
  onClose: () => void;
}) {
  return (
    <Modal open title={member.organizationName ?? '비즈니스 회원'} onClose={onClose}>
      <div className="flex items-center gap-3 pb-4">
        <Avatar
          src={member.logoUrl}
          alt=""
          fallback={(member.organizationName ?? '?').slice(0, 1)}
        />
        <MemberStatusBadge value={member.status} />
      </div>
      <DescriptionList
        items={[
          { label: '회원 ID', value: member.userId },
          { label: '회사명', value: orDash(member.organizationName) },
          { label: '계정 이메일', value: orDash(member.email), full: true },
          { label: '알림 이메일', value: orDash(member.notificationEmail), full: true },
          { label: '담당자', value: orDash(member.managerName) },
          { label: '담당자 연락처', value: orDash(member.managerPhone) },
          { label: '가입일', value: formatDateTime(member.joinedAt) },
          { label: '탈퇴일', value: member.withdrawnAt ? formatDateTime(member.withdrawnAt) : '-' },
        ]}
      />
      <h3 className="pt-6 pb-2.5 text-base font-bold text-gray-900">기업 정보</h3>
      <DescriptionList items={companyInfoItems(member)} />
      <h3 className="pt-6 pb-2.5 text-base font-bold text-gray-900">담당자 정보</h3>
      <DescriptionList items={managerInfoItems(member)} />
      <div className="flex justify-end gap-2 pt-6">
        {/* 북마크·작성 글·등록 공고는 상세(LC-3530)에만 있다. */}
        <Link
          to={`/members/companies/${member.userId}`}
          className="inline-flex h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-base font-semibold text-gray-900 transition-colors hover:bg-gray-50"
        >
          상세 보기
        </Link>
        <Button variant="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Modal>
  );
}
