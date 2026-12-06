import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Callout, DescriptionList, Modal } from '@ogonggo/ui';
import {
  useChangeCustomerStage,
  useCustomerDetail,
  useDeleteCustomer,
} from '@/entities/customer/api/useCustomers';
import {
  CUSTOMER_STAGE_OPTIONS,
  CustomerJoinedBadge,
  CustomerStageBadge,
  customerCategoryLabel,
  customerDealStatusLabel,
  customerDisplayName,
  customerSourceLabel,
} from '@/entities/customer/model/labels';
import { CustomerFormModal } from '@/features/customer-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { isFollowUpDue, todayInSeoul } from '@/entities/sales-lead/model/labels';
import { formatCount, formatDate } from '@/shared/lib/format';
import { StageControl, TimelineNotes } from '@/widgets/sales-timeline';
import { MemberLinkSection } from './MemberLinkSection';

/** AI 비서 패널이 열려 있으면 그 폭만큼 비켜 선다(`SalesLeadDetailDialog` 와 같은 방식). */
const DIALOG_CLASS =
  'w-[min(72rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto';

/**
 * 고객사 상세 모달. 2열이다 — 왼쪽 정보·회원 연결·고정 메모, 오른쪽 타임라인·광고 계약·같은 회사 담당자(백엔드 LC-3704).
 *
 * 단계는 `StageControl` 로만 바꾼다(`PATCH .../stage`). 수정 폼(PUT)은 단계를 받지 않는다. 바꾸면 서버가 `상태변경` 메모를 남긴다.
 * 광고 계약은 이 사람의 계약 전부(상태 무관)이고, 리드에서 보낸 고객사의 타임라인에는 리드 때의 메모도 이어서 보인다.
 *
 * 수정은 폼 모달을 같은 자리에 대신 띄운다. 서버에 메모만 바꾸는 경로가 없어(PUT 이 통째로 바꾼다) 고정 메모도 같은
 * 폼에서 고친다. 같은 회사 담당자를 누르면 그 사람 상세로 옮겨 가고, 추가하면 만든 사람 상세를 연다.
 */
export function CustomerDetailDialog({
  customerId,
  onClose,
  onOpenCustomer,
}: {
  customerId: number;
  onClose: () => void;
  /** 같은 회사 담당자나 방금 추가한 담당자를 열 때 부른다. */
  onOpenCustomer: (customerId: number) => void;
}) {
  const { data: customer, isPending, isError } = useCustomerDetail(customerId);
  const remove = useDeleteCustomer();
  const changeStage = useChangeCustomerStage(customerId);
  const [isEditing, setIsEditing] = useState(false);
  const [isAddingColleague, setIsAddingColleague] = useState(false);
  const today = todayInSeoul();

  if (isEditing && customer) {
    return <CustomerFormModal customer={customer} onClose={() => setIsEditing(false)} />;
  }
  if (isAddingColleague && customer) {
    return (
      <CustomerFormModal
        initialCompanyName={customer.companyName}
        companyNameLocked
        onClose={() => setIsAddingColleague(false)}
        onSaved={onOpenCustomer}
      />
    );
  }

  return (
    <Modal
      open
      title={customer ? customerDisplayName(customer) : '고객사'}
      onClose={onClose}
      className={DIALOG_CLASS}
    >
      {isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : isError || !customer ? (
        <Callout tone="error">고객사를 찾을 수 없습니다.</Callout>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-5">
            <CustomerStageBadge value={customer.stage} />
            <CustomerJoinedBadge joined={customer.joined} />
            <span className="flex-1" />
            <Button size="sm" variant="secondary" onClick={() => setIsEditing(true)}>
              수정
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `${customerDisplayName(customer)} 고객사를 지울까요? 연결한 오공고 회원도 함께 끊깁니다.`,
                  )
                ) {
                  remove.mutate(customer.id, { onSuccess: onClose });
                }
              }}
            >
              삭제
            </Button>
          </div>
          {remove.isError ? (
            <Callout tone="error" className="mb-4">
              {serverErrorMessage(remove.error) ?? '고객사를 지우지 못했습니다.'}
            </Callout>
          ) : null}
          <div className="pb-5">
            <StageControl
              value={customer.stage}
              options={CUSTOMER_STAGE_OPTIONS}
              pending={changeStage.isPending}
              error={changeStage.error}
              onChange={(stage, content, done) =>
                changeStage.mutate(
                  { stage: stage as typeof customer.stage, content },
                  { onSuccess: done },
                )
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <DescriptionList
                items={[
                  { label: '직함', value: customer.title ?? '-' },
                  { label: '담당자', value: customer.manager?.name ?? '-' },
                  { label: '이메일', value: customer.email ?? '-' },
                  { label: '전화번호', value: customer.phone ?? '-' },
                  { label: '유입 경로', value: customerSourceLabel(customer.source) },
                  { label: '카테고리', value: customerCategoryLabel(customer.category) },
                  {
                    label: '누적 거래액',
                    value:
                      customer.totalPaymentAmount > 0
                        ? `${formatCount(customer.totalPaymentAmount)}원`
                        : '-',
                  },
                  { label: '마지막 연락일', value: customer.lastContactedDate ?? '-' },
                  {
                    label: '다음 일정',
                    value: customer.nextScheduledNote ? (
                      <span
                        className={
                          isFollowUpDue(customer.nextScheduledNote.date, today)
                            ? 'font-semibold text-red-500'
                            : undefined
                        }
                      >
                        {[customer.nextScheduledNote.date, customer.nextScheduledNote.content]
                          .filter(Boolean)
                          .join(' ')}
                      </span>
                    ) : (
                      '-'
                    ),
                    full: true,
                  },
                ]}
              />

              <MemberLinkSection customer={customer} />

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-gray-900">고정 메모</h3>
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                    수정
                  </Button>
                </div>
                {customer.memo ? (
                  <p className="rounded-md bg-amber-50 p-3 text-sm whitespace-pre-wrap text-gray-900">
                    {customer.memo}
                  </p>
                ) : (
                  <p className="text-sm text-gray-500">고정 메모가 없습니다.</p>
                )}
              </section>
            </div>

            <div className="flex flex-col gap-6">
              <TimelineNotes
                target={{ targetType: 'CUSTOMER', targetId: customer.id }}
                notes={customer.timelineNotes}
              />

              <section className="flex flex-col gap-2">
                <h3 className="text-base font-bold text-gray-900">
                  광고 계약 {customer.advertisementContracts.length}
                  {customer.activeDeals.length > 0 ? (
                    <span className="pl-2 text-sm font-normal text-gray-500">
                      진행 중 {customer.activeDeals.length}
                    </span>
                  ) : null}
                </h3>
                {customer.advertisementContracts.length === 0 ? (
                  <p className="text-sm text-gray-500">이 사람의 광고 계약이 없습니다.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
                    {customer.advertisementContracts.map((deal) => (
                      <li
                        key={deal.contractId}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-col">
                          <Link
                            to={`/business/advertisement-contracts/${deal.contractId}`}
                            target="_blank"
                            className="truncate text-sm font-semibold text-gray-900 underline-offset-2 hover:underline"
                          >
                            {deal.recruitmentTitle}
                          </Link>
                          <span className="text-xs text-gray-500">
                            {customerDealStatusLabel(deal.status)} · {formatDate(deal.registeredAt)}
                          </span>
                        </div>
                        <span className="shrink-0 text-sm text-gray-900">
                          {deal.paymentAmount
                            ? `${formatCount(deal.paymentAmount)}원`
                            : deal.budgetAmount
                              ? `예산 ${formatCount(deal.budgetAmount)}원`
                              : '-'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-gray-900">
                    같은 회사 담당자 {customer.sameCompanyCustomers.length}
                  </h3>
                  <Button size="sm" variant="ghost" onClick={() => setIsAddingColleague(true)}>
                    + 같은 회사 사람 추가
                  </Button>
                </div>
                {customer.sameCompanyCustomers.length === 0 ? (
                  <p className="text-sm text-gray-500">같은 회사로 적힌 다른 담당자가 없습니다.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
                    {customer.sameCompanyCustomers.map((colleague) => (
                      <li key={colleague.id}>
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(colleague.id)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-gray-50"
                        >
                          <span className="text-sm font-semibold text-gray-900">
                            {colleague.name ?? '-'}
                          </span>
                          <span className="text-xs text-gray-500">{colleague.title ?? ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
