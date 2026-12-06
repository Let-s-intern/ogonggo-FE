import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Callout, Input } from '@ogonggo/ui';
import type {
  AdminCustomerDetailResponse,
  AdminCustomerMemberCandidateResponse,
  AdminCustomerMemberResponse,
} from '@ogonggo/api/src/admin';
import {
  useCustomerMemberSearch,
  useLinkCustomerMember,
  useUnlinkCustomerMember,
} from '@/entities/customer/api/useCustomers';
import {
  customerMatchReasonLabel,
  customerMemberStatusLabel,
} from '@/entities/customer/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 오공고 회원 연결. 서버는 자동으로 잇지 않는다 — 후보를 보여 주고 운영자가 `연결` 을 고른다.
 *
 * - 연결됨: 회원 카드와 `연결 해제`.
 * - 후보: 이메일·이름과 회사·같은 이메일 도메인이 맞은 회원. 근거를 칩으로 보인다. 연결이 있으면 서버가 비운다.
 * - 직접 검색: 비즈니스 회원 검색(`GET /company-members`)을 쓴다. 회사명·담당자·로그인 이메일은 `keyword` 로, 전화번호(숫자 7자리
 *   이상)는 `phone` 으로 찾는다.
 *
 * `오공고 가입` 은 연결이 없어도 회사명이 같은 기업 회원이 있으면 켜진다. 이 구역의 `연결됨` 과는 다른 말이다.
 */
export function MemberLinkSection({ customer }: { customer: AdminCustomerDetailResponse }) {
  const link = useLinkCustomerMember(customer.id);
  const unlink = useUnlinkCustomerMember(customer.id);
  const [searching, setSearching] = useState(false);
  const error = link.error ?? unlink.error;
  const pending = link.isPending || unlink.isPending;
  const candidates = customer.memberCandidates;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-gray-900">오공고 회원 연결</h3>
        {customer.linkedMember ? (
          <Badge tone="success">연결됨</Badge>
        ) : candidates.length > 0 ? (
          <Badge tone="urgent">후보 {candidates.length}명 · 확인 필요</Badge>
        ) : (
          <Badge tone="neutral">연결 없음</Badge>
        )}
      </div>

      {customer.linkedMember ? (
        <MemberCard member={customer.linkedMember}>
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              if (window.confirm('회원 연결을 끊을까요? 고객사와 기록은 그대로 남습니다.'))
                unlink.mutate();
            }}
          >
            연결 해제
          </Button>
        </MemberCard>
      ) : candidates.length > 0 ? (
        candidates.map((candidate) => (
          <CandidateCard
            key={candidate.member.userId}
            candidate={candidate}
            pending={pending}
            onLink={() => link.mutate(candidate.member.userId)}
          />
        ))
      ) : (
        <p className="text-sm text-gray-500">같은 이메일·이름·회사로 가입한 회원이 아직 없어요.</p>
      )}

      {searching ? (
        <MemberSearch
          pending={pending}
          linkedUserId={customer.linkedMember?.userId}
          onPick={(userId) => link.mutate(userId, { onSuccess: () => setSearching(false) })}
          onCancel={() => setSearching(false)}
        />
      ) : (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setSearching(true)}>
          {customer.linkedMember ? '다른 회원으로 바꾸기' : '회원 직접 검색해서 연결'}
        </Button>
      )}

      {error ? (
        <Callout tone="error">
          {serverErrorMessage(error) ?? '회원 연결을 바꾸지 못했습니다.'}
        </Callout>
      ) : null}
    </section>
  );
}

function MemberCard({
  member,
  children,
}: {
  member: AdminCustomerMemberResponse;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-200 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-gray-900">
            {member.organizationName ?? '-'} - {member.managerName ?? '-'}
          </span>
          <span className="text-xs text-gray-500">
            {member.email ?? '-'}
            {member.status !== 'ACTIVE' ? ` · ${customerMemberStatusLabel(member.status)}` : ''}
          </span>
        </div>
        <Link
          to={`/members/companies/${member.userId}`}
          target="_blank"
          className="shrink-0 text-xs text-gray-500 underline hover:text-gray-900"
        >
          회원 상세
        </Link>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

function CandidateCard({
  candidate,
  pending,
  onLink,
}: {
  candidate: AdminCustomerMemberCandidateResponse;
  pending: boolean;
  onLink: () => void;
}) {
  return (
    <MemberCard member={candidate.member}>
      {candidate.reasons.map((reason) => (
        <Badge key={reason} tone="main">
          {customerMatchReasonLabel(reason)}
        </Badge>
      ))}
      <span className="flex-1" />
      <Button size="sm" disabled={pending} onClick={onLink}>
        같은 사람으로 연결
      </Button>
    </MemberCard>
  );
}

function MemberSearch({
  pending,
  linkedUserId,
  onPick,
  onCancel,
}: {
  pending: boolean;
  linkedUserId: number | undefined;
  onPick: (userId: number) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [keyword, setKeyword] = useState('');
  const { data, isFetching } = useCustomerMemberSearch(keyword);
  const members = keyword ? (data?.items ?? []) : [];

  return (
    <div className="flex flex-col gap-2 rounded-md bg-gray-50 p-3">
      {/* 위젯끼리는 가져오지 않아 목록 검색창(`widgets/list-toolbar`) 대신 칸을 따로 둔다. Enter 로 찾는다. */}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setKeyword(draft.trim());
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="회사명·담당자·이메일·전화번호"
          aria-label="비즈니스 회원 검색"
          className="h-9 flex-1 text-sm"
          autoFocus
        />
        <Button type="submit" size="sm">
          찾기
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
          닫기
        </Button>
      </form>
      {!keyword ? null : isFetching && members.length === 0 ? (
        <p className="text-sm text-gray-400">찾는 중</p>
      ) : members.length === 0 ? (
        <p className="text-sm text-gray-500">맞는 비즈니스 회원이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200">
          {members.map((member) => (
            <li key={member.userId} className="flex items-center justify-between gap-2 py-2">
              <div className="flex flex-col">
                <span className="text-sm text-gray-900">
                  {member.organizationName ?? '-'} - {member.managerName ?? '-'}
                </span>
                <span className="text-xs text-gray-500">{member.email ?? '-'}</span>
              </div>
              <Button
                size="sm"
                disabled={pending || member.userId === linkedUserId}
                onClick={() => onPick(member.userId)}
              >
                {member.userId === linkedUserId ? '연결됨' : '연결'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
