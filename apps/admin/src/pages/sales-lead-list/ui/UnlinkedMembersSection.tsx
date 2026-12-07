import { useState } from 'react';
import type { AdminSalesLeadUnlinkedMemberResponse } from '@ogonggo/api/src/admin';
import { Badge, Button, Callout, DataTable, Pagination, type DataTableColumn } from '@ogonggo/ui';
import {
  useAddSalesLeadsFromMembers,
  useUnlinkedCompanyMembers,
} from '@/entities/sales-lead/api/useSalesLeads';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount, formatDate } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { SearchBox } from '@/widgets/list-toolbar';

/**
 * 리드 탭의 `리드에 없는 비즈니스 회원 N`(PRD 목표 10, LC-3707). 어느 리드·고객사 행에도 연결되지 않은 가입 회원을 보이고,
 * 골라서 또는 모두 리드로 더한다. 서버가 회원 값으로 리드(구분 리드, 단계 시작 전)를 만들어 그 회원과 잇고, 같은 사람으로
 * 보이는 연결 안 된 행이 이미 있으면 새로 만들지 않고 그 행에 잇는다(`비슷한 리드 있음`).
 *
 * 접힌 줄 하나로 두고 펼치면 검색·표·페이지가 나온다. 리드 목록을 가리지 않으려는 것이다. 고른 회원은 페이지를 넘겨도
 * 남는다. `모두 추가` 는 검색어에 맞는 회원 전부를 서버에서 모아 500명씩 보낸다.
 */
export function UnlinkedMembersSection({
  onOpenLead,
}: {
  onOpenLead: (salesLeadId: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const { data, isPending, isError } = useUnlinkedCompanyMembers(keyword, page);
  const add = useAddSalesLeadsFromMembers();
  const total = data?.pageInfo.totalElements;
  const items = data?.items ?? [];

  const toggle = (userId: number) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  const pageAllSelected = items.length > 0 && items.every((member) => selected.has(member.userId));
  const togglePage = () =>
    setSelected((previous) => {
      const next = new Set(previous);
      for (const member of items) {
        if (pageAllSelected) next.delete(member.userId);
        else next.add(member.userId);
      }
      return next;
    });
  const onAdded = () => setSelected(new Set());

  const columns: DataTableColumn<AdminSalesLeadUnlinkedMemberResponse>[] = [
    {
      key: 'select',
      header: '선택',
      width: 'w-14',
      render: (member) => (
        <input
          type="checkbox"
          aria-label={`${member.organizationName ?? '회사명 없음'} ${member.managerName ?? ''} 고르기`}
          checked={selected.has(member.userId)}
          onChange={() => toggle(member.userId)}
          className="size-4"
        />
      ),
    },
    {
      key: 'organizationName',
      header: '회사명',
      render: (member) => <ClampText text={member.organizationName} className="w-44" />,
    },
    {
      key: 'managerName',
      header: '담당자 이름',
      render: (member) => <ClampText text={member.managerName} className="w-24" />,
    },
    {
      key: 'managerTitle',
      header: '직함',
      render: (member) => <ClampText text={member.managerTitle} className="w-24" />,
    },
    {
      key: 'email',
      header: '이메일',
      // 리드에 들어갈 값과 같게 알림 이메일을 먼저 보인다.
      render: (member) => (
        <ClampText text={member.notificationEmail || member.email} className="w-52" />
      ),
    },
    {
      key: 'managerPhone',
      header: '전화',
      render: (member) => <ClampText text={member.managerPhone} className="w-28" />,
    },
    {
      key: 'joinedAt',
      header: '가입일',
      render: (member) => formatDate(member.joinedAt),
    },
    {
      key: 'similar',
      header: '비슷한 리드',
      render: (member) =>
        member.similarSalesLeadId ? (
          <button
            type="button"
            title="추가하면 새로 만들지 않고 이 행에 연결해요. 눌러서 열어 봐요."
            onClick={() => onOpenLead(member.similarSalesLeadId as number)}
          >
            <Badge tone="neutral">비슷한 리드 있음</Badge>
          </button>
        ) : (
          '-'
        ),
    },
  ];

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center justify-between text-left"
      >
        <span className="text-sm font-bold text-gray-900">
          리드에 없는 비즈니스 회원 {total === undefined ? '' : formatCount(total)}
        </span>
        <span className="text-xs text-gray-500">{open ? '접기' : '펼치기'}</span>
      </button>

      {open ? (
        <>
          <p className="text-xs text-gray-500">
            어느 리드·고객사에도 연결되지 않은 가입 회원이에요. 추가하면 회원 정보로 리드를 만들고
            회원과 연결해요. 같은 사람으로 보이는 리드가 이미 있으면 새로 만들지 않고 그 리드에
            연결해요.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox
              value={keyword}
              onSubmit={(value) => {
                setKeyword(value);
                setPage(1);
              }}
              placeholder="회사명·이름·이메일 검색"
            />
            <label className="flex items-center gap-1.5 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={pageAllSelected}
                onChange={togglePage}
                disabled={items.length === 0}
                className="size-4"
              />
              이 페이지 모두 고르기
            </label>
            <span className="flex-1" />
            <Button
              size="sm"
              variant="secondary"
              disabled={selected.size === 0 || add.isPending}
              onClick={() => add.mutate({ userIds: [...selected] }, { onSuccess: onAdded })}
            >
              선택 추가 {selected.size > 0 ? `${selected.size}명` : ''}
            </Button>
            <Button
              size="sm"
              disabled={!total || add.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `${keyword ? '검색에 맞는 ' : ''}회원 ${formatCount(total ?? 0)}명을 모두 리드로 추가할까요?`,
                  )
                ) {
                  add.mutate({ all: true, keyword }, { onSuccess: onAdded });
                }
              }}
            >
              {add.isPending
                ? '추가하는 중'
                : `${keyword ? '검색 결과 ' : ''}모두 추가 ${total ? `${formatCount(total)}명` : ''}`}
            </Button>
          </div>

          {add.isSuccess && add.data ? (
            <Callout tone="success">
              {formatCount(add.data.requested)}명 중 새로 {formatCount(add.data.createdCount)}명을
              리드로 만들고, 비슷한 리드 {formatCount(add.data.linkedCount)}명에 연결했어요.
              {add.data.skippedCount > 0
                ? ` 이미 연결됐거나 찾을 수 없는 ${formatCount(add.data.skippedCount)}명은 건너뛰었어요.`
                : ''}
            </Callout>
          ) : null}
          {add.isError ? (
            <Callout tone="error">
              {serverErrorMessage(add.error) ??
                '추가하지 못했습니다. 다시 누르면 이미 연결된 회원은 건너뜁니다.'}
            </Callout>
          ) : null}

          {isError ? (
            <Callout tone="error">리드에 없는 비즈니스 회원을 불러오지 못했습니다.</Callout>
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={items}
                rowKey={(member) => member.userId}
                isLoading={isPending}
                emptyMessage={
                  keyword
                    ? '검색에 맞는 회원이 없습니다.'
                    : '리드에 없는 비즈니스 회원이 없습니다. 모두 리드·고객사에 연결돼 있어요.'
                }
              />
              <Pagination
                page={page}
                totalPages={data?.pageInfo.totalPages ?? 1}
                onChange={setPage}
              />
            </>
          )}
        </>
      ) : null}
    </section>
  );
}
