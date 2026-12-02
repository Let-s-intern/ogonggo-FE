import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, Button, Callout, DescriptionList, Modal } from '@ogonggo/ui';
import { useDeleteSalesLead, useSalesLeadDetail } from '@/entities/sales-lead/api/useSalesLeads';
import {
  SalesLeadStageBadge,
  isFollowUpDue,
  salesLeadCategoryLabel,
  salesLeadContactChannelLabel,
  salesLeadDisplayName,
  salesLeadSourceLabel,
  todayInSeoul,
} from '@/entities/sales-lead/model/labels';
import { customerPrefillFromLead } from '@/entities/customer/model/prefill';
import { CustomerFormModal } from '@/features/customer-form';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { ActivityTimeline } from './ActivityTimeline';
import { MemberLinkSection } from './MemberLinkSection';

/** AI 비서 패널이 열려 있으면 그 폭만큼 비켜 선다(`BootcampDetailDialog` 와 같은 방식). */
const DIALOG_CLASS =
  'w-[min(72rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto';

/**
 * 리드 상세 모달(시안 ⑦). 2열이다 — 왼쪽 정보·회원 연결·메모, 오른쪽 컨택 기록.
 *
 * 시안의 `진행 중 딜`·`같은 회사`·`고객사로 전환` 은 백엔드에 없어 그리지 않는다(PR #172 `뺀 것`: 회사 묶기·단계 `계약`).
 * 단계 이동은 `수정` 폼에서 한다 — 서버에 단계만 바꾸는 경로가 없고 PUT 이 통째로 바꾼다.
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
  const [isEditing, setIsEditing] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const navigate = useNavigate();

  if (isEditing && lead) {
    return <SalesLeadFormModal lead={lead} onClose={() => setIsEditing(false)} />;
  }

  // 리드는 지우지 않는다. 고객사를 만들면 그 고객사 상세로 가고, 닫으면 리드 상세로 돌아온다.
  if (isRegistering && lead) {
    return (
      <CustomerFormModal
        initialValues={customerPrefillFromLead(lead)}
        onClose={() => setIsRegistering(false)}
        onSaved={(customerId) => navigate(`/members/customers?customer=${customerId}`)}
      />
    );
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
            <Button size="sm" variant="secondary" onClick={() => setIsRegistering(true)}>
              고객사로 등록
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setIsEditing(true)}>
              수정 · 단계 이동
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

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <DescriptionList
                items={[
                  { label: '직함', value: lead.title ?? '-' },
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
                    label: '다음 액션',
                    value: (
                      <span
                        className={
                          isFollowUpDue(lead.nextActionDate, today)
                            ? 'font-semibold text-red-500'
                            : undefined
                        }
                      >
                        {[lead.nextActionDate, lead.nextAction].filter(Boolean).join(' ') || '-'}
                      </span>
                    ),
                    full: true,
                  },
                ]}
              />

              <MemberLinkSection lead={lead} />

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

            <ActivityTimeline salesLeadId={lead.id} activities={lead.activities} />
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
