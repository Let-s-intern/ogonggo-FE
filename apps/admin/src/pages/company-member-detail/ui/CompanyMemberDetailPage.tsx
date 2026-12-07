import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Button,
  Callout,
  Card,
  CardTitle,
  DataTable,
  DescriptionList,
  type DataTableColumn,
} from '@ogonggo/ui';
import { useCompanyMemberDetail, type CompanyMemberJob } from '@/entities/member/api/useMembers';
import { useLinkCreatedCustomerMember } from '@/entities/customer/api/useCustomers';
import { customerPrefillFromMember } from '@/entities/customer/model/prefill';
import { salesLeadPrefillFromMember } from '@/entities/sales-lead/model/prefill';
import { CustomerFormModal } from '@/features/customer-form';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { PageHeader } from '@/widgets/page-header';
import { JobReviewStatusBadge, VisibilityBadge, MemberStatusBadge } from '@/shared/config/labels';
import { companyInfoItems, managerInfoItems } from '@/entities/member/model/companySignupInfo';
import { formatCount, formatDate, formatDateTime } from '@/shared/lib/format';

/**
 * 비즈니스 회원 상세. 회원 정보는 읽기 전용이고, 활동 중인 회원이면 그 회원 대신 공고를 올리는 버튼이 있다(FE #568).
 *
 * 그 회사가 등록한 공고를 함께 보여준다. 검수 대기가 섞여 있으면 여기서 바로 채용공고 상세로
 * 넘어갈 수 있다. 가입 때 낸 기업·담당자 정보(LC-3526)는 목록 모달과 같은 줄이다(`companySignupInfo`).
 * 공고는 API 가 최근 등록 순 최대 50건만 주므로 공고 현황 숫자도 그 50건 기준이다(LC-3530).
 */
export function CompanyMemberDetailPage() {
  const { memberId } = useParams();
  const navigate = useNavigate();
  const { data, isPending, isError } = useCompanyMemberDetail(Number(memberId));
  const [isAddingLead, setIsAddingLead] = useState(false);
  const [isAddingCustomer, setIsAddingCustomer] = useState(false);
  /** 저장 결과. 저장하면 이동하지 않고 이 화면에 남긴다. `to` 는 만든 것을 볼 수 있는 주소다. */
  const [notice, setNotice] = useState<{
    tone: 'success' | 'warning';
    message: string;
    to: string;
    toLabel: string;
  } | null>(null);
  const linkMember = useLinkCreatedCustomerMember();

  if (isPending) {
    return <p className="text-sm text-gray-500">불러오는 중입니다.</p>;
  }

  if (isError || !data) {
    return (
      <>
        <PageHeader
          title="비즈니스 회원"
          backTo={{ to: '/sales/accounts', label: '회원·리드·고객사' }}
        />
        <Callout tone="error">비즈니스 회원을 찾을 수 없습니다.</Callout>
      </>
    );
  }

  // 공고 현황 요약. 상세에 들어온 이유가 대개 "이 회사 것 중 밀린 게 있나"라서 위로 올린다.
  const pendingCount = data.jobs.filter((job) => job.reviewStatus === 'PENDING').length;
  const visibleCount = data.jobs.filter((job) => job.visibility === 'VISIBLE').length;
  const totalViewCount = data.jobs.reduce((sum, job) => sum + job.viewCount, 0);

  const jobColumns: DataTableColumn<CompanyMemberJob>[] = [
    { key: 'title', header: '제목', render: (row) => row.title },
    {
      key: 'visibility',
      header: '노출',
      width: 'w-24',
      render: (row) => <VisibilityBadge value={row.visibility} />,
    },
    {
      key: 'reviewStatus',
      header: '검수',
      width: 'w-28',
      render: (row) => <JobReviewStatusBadge value={row.reviewStatus} />,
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
        title={data.organizationName ?? '비즈니스 회원'}
        backTo={{ to: '/sales/accounts', label: '회원·리드·고객사' }}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setIsAddingLead(true)}>
              리드로 추가
            </Button>
            <Button variant="secondary" onClick={() => setIsAddingCustomer(true)}>
              고객사로 추가
            </Button>
            {/* 정지·탈퇴 회원에게는 백엔드가 대리 등록을 거절한다(409 `COMPANY_MEMBER_NOT_ACTIVE`). */}
            {data.status === 'ACTIVE' ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => navigate(`/members/companies/${data.userId}/jobs/new`)}
                >
                  채용공고 대리 등록
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => navigate(`/members/companies/${data.userId}/bootcamps/new`)}
                >
                  부트캠프 대리 등록
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {notice ? (
        <Callout tone={notice.tone} className="mb-4 flex items-center justify-between gap-2">
          <span>{notice.message}</span>
          <Button size="sm" variant="ghost" onClick={() => navigate(notice.to)}>
            {notice.toLabel}
          </Button>
        </Callout>
      ) : null}

      <Card>
        <CardTitle>기본 정보</CardTitle>
        <DescriptionList
          className="pt-4"
          columns={2}
          items={[
            { label: '회사명', value: data.organizationName ?? '-' },
            { label: '상태', value: <MemberStatusBadge value={data.status} /> },
            { label: '계정 이메일', value: data.email ?? '-' },
            { label: '알림 이메일', value: data.notificationEmail ?? '-' },
            { label: '담당자', value: data.managerName ?? '-' },
            { label: '담당자 연락처', value: data.managerPhone ?? '-' },
            { label: '가입일', value: formatDateTime(data.joinedAt) },
            {
              label: '탈퇴일',
              value: data.withdrawnAt ? formatDateTime(data.withdrawnAt) : '-',
            },
          ]}
        />
      </Card>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>기업 정보</CardTitle>
          <DescriptionList className="pt-4" columns={2} items={companyInfoItems(data)} />
        </Card>
        <Card>
          <CardTitle>담당자 정보</CardTitle>
          <DescriptionList className="pt-4" columns={2} items={managerInfoItems(data)} />
        </Card>
      </div>

      {data.status === 'SUSPENDED' ? (
        <Callout tone="warning" className="mt-4">
          정지된 회원입니다. 이 회사의 공고를 함께 내릴지는 운영 쿼리로 판단합니다.
        </Callout>
      ) : null}

      <Card className="mt-4">
        <CardTitle>공고 현황</CardTitle>
        <DescriptionList
          className="pt-4"
          columns={4}
          items={[
            { label: '전체', value: formatCount(data.jobs.length) },
            { label: '검수 대기', value: formatCount(pendingCount) },
            { label: '노출 중', value: formatCount(visibleCount) },
            { label: '누적 조회', value: formatCount(totalViewCount) },
          ]}
        />
        {pendingCount > 0 ? (
          <Callout tone="warning" className="mt-4">
            검수 대기 {formatCount(pendingCount)}건이 있습니다. 아래 목록에서 해당 공고로 넘어갈 수
            있습니다.
          </Callout>
        ) : null}
      </Card>

      <div className="pt-6">
        <h2 className="pb-3 text-base font-bold text-gray-900">
          등록 공고 {formatCount(data.jobs.length)}건
        </h2>
        <DataTable
          columns={jobColumns}
          rows={data.jobs}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/content/jobs/${row.id}`)}
          emptyMessage="등록한 공고가 없습니다."
        />
      </div>

      {isAddingLead ? (
        <SalesLeadFormModal
          initialValues={salesLeadPrefillFromMember(data)}
          onClose={() => setIsAddingLead(false)}
          onSaved={(salesLeadId) =>
            setNotice({
              tone: 'success',
              message: '리드로 추가했습니다.',
              to: `/sales/accounts?tab=leads&lead=${salesLeadId}`,
              toLabel: '리드 보기',
            })
          }
        />
      ) : null}
      {isAddingCustomer ? (
        <CustomerFormModal
          initialValues={customerPrefillFromMember(data)}
          onClose={() => setIsAddingCustomer(false)}
          onSaved={(customerId) => {
            const to = `/sales/accounts?tab=customers&customer=${customerId}`;
            // 연결이 실패해도 고객사는 이미 만들어졌다. 지우지 않고 실패를 알린다.
            linkMember.mutate(
              { customerId, userId: data.userId },
              {
                onSuccess: () =>
                  setNotice({
                    tone: 'success',
                    message: '고객사로 추가하고 이 회원과 연결했습니다.',
                    to,
                    toLabel: '고객사 보기',
                  }),
                onError: () =>
                  setNotice({
                    tone: 'warning',
                    message:
                      '고객사로 추가했지만 이 회원과 연결하지 못했습니다. 고객사 상세에서 다시 연결해 주세요.',
                    to,
                    toLabel: '고객사 보기',
                  }),
              },
            );
          }}
        />
      ) : null}
    </>
  );
}
