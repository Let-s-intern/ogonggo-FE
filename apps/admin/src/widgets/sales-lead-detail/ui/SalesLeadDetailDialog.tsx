import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge, Button, Callout, DescriptionList, Modal } from '@ogonggo/ui';
import { customerDealStatusLabel } from '@/entities/customer/model/labels';
import {
  useChangeSalesLeadStage,
  useConvertSalesLeadToCustomer,
  useDeleteSalesLead,
  useSalesLeadDetail,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_STAGE_OPTIONS,
  SalesLeadStageBadge,
  isFollowUpDue,
  salesLeadCategoryLabel,
  salesLeadContactChannelLabel,
  salesLeadDisplayName,
  salesLeadSourceLabel,
  todayInSeoul,
} from '@/entities/sales-lead/model/labels';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount, formatDate } from '@/shared/lib/format';
import { StageControl, TimelineNotes } from '@/widgets/sales-timeline';
import { MemberLinkSection } from './MemberLinkSection';

/** AI 비서 패널이 열려 있으면 그 폭만큼 비켜 선다(`BootcampDetailDialog` 와 같은 방식). */
const DIALOG_CLASS =
  'w-[min(72rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto';

/**
 * 리드 상세 모달(시안 ⑦). 2열이다 — 왼쪽 정보·회원 연결·광고 계약·메모, 오른쪽 타임라인(백엔드 LC-3704).
 *
 * - 단계는 `StageControl` 로만 바꾼다(`PATCH .../stage`). 수정 폼(PUT)은 단계를 받지 않는다. 바꾸면 서버가 `상태변경` 메모를 남긴다.
 * - `고객사로 보내기` 는 서버가 새 고객사를 만들고 리드를 목록에서 뺀다. 성공하면 그 고객사 상세로 간다.
 * - 광고 계약은 이 사람의 계약 전부(상태 무관)다. 연락처가 이메일이면 계약 담당자 이메일이 같은 계약과 연결한 회원이 신청한 계약이다.
 */
export function SalesLeadDetailDialog({
  salesLeadId,
  onClose,
}: {
  salesLeadId: number;
  onClose: () => void;
}) {
  const { data: lead, isPending, isError } = useSalesLeadDetail(salesLeadId);
  const remove = useDeleteSalesLead();
  const changeStage = useChangeSalesLeadStage(salesLeadId);
  const convert = useConvertSalesLeadToCustomer(salesLeadId);
  const [isEditing, setIsEditing] = useState(false);
  const navigate = useNavigate();

  if (isEditing && lead) {
    return <SalesLeadFormModal lead={lead} onClose={() => setIsEditing(false)} />;
  }

  const today = todayInSeoul();

  return (
    <Modal
      open
      title={lead ? salesLeadDisplayName(lead) : '리드'}
      onClose={onClose}
      className={DIALOG_CLASS}
    >
      {isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : isError || !lead ? (
        <Callout tone="error">리드를 찾을 수 없습니다.</Callout>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-5">
            <SalesLeadStageBadge value={lead.stage} />
            {lead.category ? (
              <Badge tone="neutral">{salesLeadCategoryLabel(lead.category)}</Badge>
            ) : null}
            <span className="flex-1" />
            <Button
              size="sm"
              variant="secondary"
              disabled={convert.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `${salesLeadDisplayName(lead)} 리드를 고객사로 보낼까요? 리드는 목록에서 빠지고 타임라인 메모는 고객사로 이어집니다.`,
                  )
                ) {
                  convert.mutate(undefined, {
                    onSuccess: (customer) => {
                      if (customer)
                        navigate(`/sales/accounts?tab=customers&customer=${customer.id}`);
                    },
                  });
                }
              }}
            >
              {convert.isPending ? '보내는 중' : '고객사로 보내기'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setIsEditing(true)}>
              수정
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`${salesLeadDisplayName(lead)} 리드를 지울까요?`)) {
                  remove.mutate(lead.id, { onSuccess: onClose });
                }
              }}
            >
              삭제
            </Button>
          </div>
          {remove.isError ? (
            <Callout tone="error" className="mb-4">
              {serverErrorMessage(remove.error) ?? '리드를 지우지 못했습니다.'}
            </Callout>
          ) : null}
          {convert.isError ? (
            <Callout tone="error" className="mb-4">
              {serverErrorMessage(convert.error) ?? '고객사로 보내지 못했습니다.'}
            </Callout>
          ) : null}
          <div className="pb-5">
            <StageControl
              value={lead.stage}
              options={SALES_LEAD_STAGE_OPTIONS}
              pending={changeStage.isPending}
              error={changeStage.error}
              onChange={(stage, content, done) =>
                changeStage.mutate(
                  { stage: stage as typeof lead.stage, content },
                  { onSuccess: done },
                )
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <DescriptionList
                items={[
                  { label: '직함', value: lead.title ?? '-' },
                  { label: '담당자', value: lead.manager?.name ?? '-' },
                  { label: '출처', value: salesLeadSourceLabel(lead.source) },
                  { label: '연락 채널', value: salesLeadContactChannelLabel(lead.contactChannel) },
                  { label: '연락처', value: <ContactValue value={lead.contact} /> },
                  {
                    label: '웹사이트',
                    value: lead.websiteUrl ? (
                      <a
                        href={lead.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-blue-500 underline"
                      >
                        {lead.websiteUrl}
                      </a>
                    ) : (
                      '-'
                    ),
                    full: true,
                  },
                  { label: '사업자등록번호', value: lead.businessNumber ?? '-' },
                  { label: '마지막 컨택', value: lead.lastContactedDate ?? '-' },
                  {
                    label: '다음 일정',
                    value: lead.nextScheduledNote ? (
                      <span
                        className={
                          isFollowUpDue(lead.nextScheduledNote.date, today)
                            ? 'font-semibold text-red-500'
                            : undefined
                        }
                      >
                        {[lead.nextScheduledNote.date, lead.nextScheduledNote.content]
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

              <MemberLinkSection lead={lead} />

              <section className="flex flex-col gap-2">
                <h3 className="text-base font-bold text-gray-900">
                  광고 계약 {lead.advertisementContracts.length}
                </h3>
                {lead.advertisementContracts.length === 0 ? (
                  <p className="text-sm text-gray-500">이 사람의 광고 계약이 없습니다.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
                    {lead.advertisementContracts.map((contract) => (
                      <li
                        key={contract.contractId}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-col">
                          <Link
                            to={`/business/advertisement-contracts/${contract.contractId}`}
                            target="_blank"
                            className="truncate text-sm font-semibold text-gray-900 underline-offset-2 hover:underline"
                          >
                            {contract.recruitmentTitle}
                          </Link>
                          <span className="text-xs text-gray-500">
                            {customerDealStatusLabel(contract.status)} ·{' '}
                            {formatDate(contract.registeredAt)}
                          </span>
                        </div>
                        <span className="shrink-0 text-sm text-gray-900">
                          {contract.paymentAmount
                            ? `${formatCount(contract.paymentAmount)}원`
                            : contract.budgetAmount
                              ? `예산 ${formatCount(contract.budgetAmount)}원`
                              : '-'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-gray-900">메모</h3>
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                    ✎ 수정
                  </Button>
                </div>
                {lead.memo ? (
                  <p className="rounded-md bg-amber-50 p-3 text-sm whitespace-pre-wrap text-gray-900">
                    {lead.memo}
                  </p>
                ) : (
                  <p className="text-sm text-gray-500">메모가 없습니다.</p>
                )}
              </section>
            </div>

            <TimelineNotes
              target={{ targetType: 'SALES_LEAD', targetId: lead.id }}
              notes={lead.timelineNotes}
            />
          </div>
        </>
      )}
    </Modal>
  );
}

/** 연락처는 이메일·전화·링크드인 URL 이 한 칸에 섞여 온다. 모양을 보고 누를 수 있게 한다. */
function ContactValue({ value }: { value: string | undefined }) {
  if (!value) return <>-</>;
  const href = /^https?:\/\//.test(value)
    ? value
    : value.includes('@')
      ? `mailto:${value}`
      : /^[\d\s+-]+$/.test(value)
        ? `tel:${value.replace(/[^\d+]/g, '')}`
        : undefined;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="break-all text-blue-500 underline">
      {value}
    </a>
  ) : (
    <span className="break-all">{value}</span>
  );
}
