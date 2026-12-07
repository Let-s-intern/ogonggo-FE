import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Callout, DescriptionList, Modal } from '@ogonggo/ui';
import type {
  AdminSalesLeadContractResponse,
  AdminSalesLeadDetailResponse,
} from '@ogonggo/api/src/admin';
import {
  useChangeSalesLeadKind,
  useChangeSalesLeadStage,
  useDeleteSalesLead,
  useReplaceSalesLead,
  useSalesLeadDetail,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SalesLeadJoinedBadge,
  isFollowUpDue,
  salesLeadDealStatusLabel,
  salesLeadDisplayName,
  salesLeadKindLabel,
  todayInSeoul,
} from '@/entities/sales-lead/model/labels';
import { CONTRACT_STATUS_TONE } from '@/entities/advertisement-contract/lib/contract';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import {
  SalesLeadFormModal,
  optionChoices,
  toReplaceRequest,
  valuesFrom,
  withEmpty,
  type SalesLeadTextKey,
} from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount, formatDate } from '@/shared/lib/format';
import { StageControl, TimelineNotes } from '@/widgets/sales-timeline';
import {
  Editable,
  InlineContacts,
  InlineInput,
  InlineSelect,
  InlineTextarea,
  type InlineEditorProps,
} from './InlineEdit';
import { ColleagueSearch } from './ColleagueSearch';
import { MemberLinkSection } from './MemberLinkSection';

/** AI 비서 패널이 열려 있으면 그 폭만큼 비켜 선다(`BootcampDetailDialog` 와 같은 방식). */
const DIALOG_CLASS =
  'w-[min(72rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto';

interface SalesLeadDetailDialogProps {
  salesLeadId: number;
  onClose: () => void;
  /** 같은 회사 담당자나 방금 추가한 같은 회사 사람을 열 때 부른다. 부르는 쪽이 주소의 상세 id 를 바꾼다. */
  onOpenLead: (salesLeadId: number) => void;
}

/**
 * 리드·고객사 상세 모달(시안 ⑦). 리드와 고객사는 한 행이라 구분과 상관없이 같은 화면이다. 2열이다 — 왼쪽 정보·회원
 * 연결·유료 광고 신청·채용공고 등록·같은 회사 담당자·고정 메모, 오른쪽 타임라인.
 *
 * 다른 사람으로 옮겨 가면(같은 회사 담당자, 방금 추가한 사람) 안쪽을 id 로 새로 그린다. 수정 폼·변경 오류 같은 상태가 앞
 * 사람의 것으로 남지 않게 하기 위해서다.
 */
export function SalesLeadDetailDialog(props: SalesLeadDetailDialogProps) {
  return <DetailDialog key={props.salesLeadId} {...props} />;
}

/**
 * - 단계는 `StageControl` 로만 바꾼다(`PATCH .../stage`). 수정 폼(PUT)은 단계를 받지 않는다. 바꾸면 서버가 `상태변경` 메모를 남긴다.
 * - 구분은 `고객사로 바꾸기`·`리드로 되돌리기` 로만 바꾼다(`PATCH .../kind`). id 가 그대로라 모달을 닫지 않고 그 자리에서
 *   구분 표시만 바뀐다. 서버가 기록 메모(`고객사로 바꿈`·`리드로 되돌림`)를 남기고, 되돌릴 수 있어 확인 창을 띄우지 않는다.
 * - 광고 계약은 연결한 오공고 회원이 신청한 것만 붙는다(LC-3708). 연결이 없으면 0건이라 두 칸 위에 회원 연결을 안내한다.
 *   경로(`source`)로 유료 광고 신청과 채용공고 등록(비즈니스 공고 등록) 두 칸에 나눈다. 진행 중 딜(유료 광고 신청 중
 *   신청·협의 중)은 따로 칸을 두지 않고 유료 광고 신청 칸 머리에 수로 보인다.
 * - 수정은 폼 모달을 같은 자리에 대신 띄운다. 칸 하나는 더블클릭해 그 자리에서도 고친다(`inline`). 서버에 칸 하나만
 *   바꾸는 경로가 없어(PUT 이 통째로 바꾼다) 둘 다 지금 상세 값 전체를 같은 규칙(`toReplaceRequest`)으로 보낸다.
 */
function DetailDialog({ salesLeadId, onClose, onOpenLead }: SalesLeadDetailDialogProps) {
  const { data: lead, isPending, isError } = useSalesLeadDetail(salesLeadId);
  const { data: stages = [] } = useSalesOptions('STAGE');
  const { data: sources } = useSalesOptions('SOURCE');
  const { data: categories } = useSalesOptions('CATEGORY');
  const { data: contactChannels } = useSalesOptions('CONTACT_CHANNEL');
  const { data: managerOptions } = useSalesManagerOptions();
  const remove = useDeleteSalesLead();
  const changeStage = useChangeSalesLeadStage(salesLeadId);
  const changeKind = useChangeSalesLeadKind(salesLeadId);
  const replace = useReplaceSalesLead(salesLeadId);
  const [isEditing, setIsEditing] = useState(false);
  const [isAddingColleague, setIsAddingColleague] = useState(false);
  const [isSearchingColleague, setIsSearchingColleague] = useState(false);
  const [editingField, setEditingField] = useState<SalesLeadTextKey | 'additionalContacts' | null>(
    null,
  );
  const memberLinkRef = useRef<HTMLDivElement>(null);

  if (isEditing && lead) {
    return <SalesLeadFormModal lead={lead} onClose={() => setIsEditing(false)} />;
  }
  if (isAddingColleague && lead) {
    return (
      <SalesLeadFormModal
        initialValues={{ companyName: lead.companyName, kind: lead.kind }}
        companyNameLocked
        onClose={() => setIsAddingColleague(false)}
        onSaved={onOpenLead}
      />
    );
  }

  const today = todayInSeoul();

  /**
   * 더블클릭으로 칸을 연다. 한 번에 한 칸만 연다. 저장 중에는 다른 칸을 열지 않는다 — 앞 저장이 끝나 상세를 다시 읽기 전에
   * 다음 칸을 저장하면 앞에서 바꾼 값이 빠진 상세로 PUT 이 가서 되돌려진다.
   */
  const startEdit = (key: SalesLeadTextKey | 'additionalContacts') => {
    if (replace.isPending) return;
    replace.reset();
    setEditingField(key);
  };

  /** 더블클릭으로 고치는 글자 칸. 지금 상세 값 전체에 이 칸만 바꿔 보낸다. */
  const inline = (
    current: AdminSalesLeadDetailResponse,
    key: SalesLeadTextKey,
    display: ReactNode,
    renderEditor: (props: InlineEditorProps) => ReactNode,
    inlineText = false,
  ) => (
    <Editable
      inline={inlineText}
      editing={editingField === key}
      onEdit={() => startEdit(key)}
      display={display}
      editor={() =>
        renderEditor({
          initial: valuesFrom(current)[key],
          pending: replace.isPending,
          error: replace.error,
          onSave: (value) =>
            replace.mutate(toReplaceRequest({ ...valuesFrom(current), [key]: value }), {
              onSuccess: () => setEditingField(null),
            }),
          onCancel: () => setEditingField(null),
        })
      }
    />
  );

  // 담당자가 선택지(관리자 100명까지)에 없어도 현재 값을 잃지 않게 한 칸을 더한다(폼 모달과 같다).
  const managerChoices = (current: AdminSalesLeadDetailResponse) => {
    const managers = [...(managerOptions ?? [])];
    const manager = current.manager;
    if (manager && !managers.some((option) => option.value === String(manager.userId))) {
      managers.push({
        value: String(manager.userId),
        label: manager.name ?? `회원 ${manager.userId}`,
      });
    }
    return withEmpty('선택 안 함', managers);
  };

  return (
    <Modal
      open
      title={
        lead ? (
          <span className="inline-flex flex-wrap items-start gap-x-1">
            {inline(
              lead,
              'companyName',
              lead.companyName,
              (props) => (
                <InlineInput
                  {...props}
                  label="회사명"
                  required="회사명은 비울 수 없습니다."
                  maxLength={150}
                  className="inline-block w-56"
                />
              ),
              true,
            )}
            <span>-</span>
            {inline(
              lead,
              'name',
              lead.name || <span className="font-normal text-gray-400">이름 없음</span>,
              (props) => (
                <InlineInput
                  {...props}
                  label="이름"
                  required="이름은 비울 수 없습니다."
                  maxLength={50}
                  className="inline-block w-40"
                />
              ),
              true,
            )}
          </span>
        ) : (
          '리드·고객사'
        )
      }
      onClose={onClose}
      className={DIALOG_CLASS}
    >
      {isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : isError || !lead ? (
        <Callout tone="error">리드·고객사를 찾을 수 없습니다.</Callout>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-5">
            <Badge tone={lead.kind === 'CUSTOMER' ? 'main' : 'neutral'}>
              {salesLeadKindLabel(lead.kind)}
            </Badge>
            <SalesStageBadge stage={lead.stage} stages={stages} />
            <SalesLeadJoinedBadge joined={lead.joined} />
            {lead.category ? <Badge tone="neutral">{lead.category.name}</Badge> : null}
            <span className="flex-1" />
            <Button
              size="sm"
              variant="secondary"
              disabled={changeKind.isPending}
              onClick={() =>
                changeKind.mutate({ kind: lead.kind === 'CUSTOMER' ? 'LEAD' : 'CUSTOMER' })
              }
            >
              {changeKind.isPending
                ? '바꾸는 중'
                : lead.kind === 'CUSTOMER'
                  ? '리드로 되돌리기'
                  : '고객사로 바꾸기'}
            </Button>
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
                    `${salesLeadDisplayName(lead)} ${salesLeadKindLabel(lead.kind)}를 지울까요? 연결한 오공고 회원도 함께 끊깁니다.`,
                  )
                ) {
                  remove.mutate(lead.id, { onSuccess: onClose });
                }
              }}
            >
              삭제
            </Button>
          </div>
          {remove.isError ? (
            <Callout tone="error" className="mb-4">
              {serverErrorMessage(remove.error) ?? '지우지 못했습니다.'}
            </Callout>
          ) : null}
          {changeKind.isError ? (
            <Callout tone="error" className="mb-4">
              {serverErrorMessage(changeKind.error) ?? '구분을 바꾸지 못했습니다.'}
            </Callout>
          ) : null}
          <div className="pb-5">
            <StageControl
              value={lead.stage}
              pending={changeStage.isPending}
              error={changeStage.error}
              onChange={(stageOptionId, content, done) =>
                changeStage.mutate({ stageOptionId, content }, { onSuccess: done })
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <DescriptionList
                items={[
                  {
                    label: '직함',
                    value: inline(lead, 'title', lead.title ?? '-', (props) => (
                      <InlineInput {...props} label="직함" maxLength={50} />
                    )),
                  },
                  {
                    label: '담당자',
                    value: inline(lead, 'managerUserId', lead.manager?.name ?? '-', (props) => (
                      <InlineSelect {...props} label="담당자" options={managerChoices(lead)} />
                    )),
                  },
                  {
                    label: '이메일',
                    value: inline(lead, 'email', <ContactValue value={lead.email} />, (props) => (
                      <InlineInput {...props} label="이메일" type="email" maxLength={255} />
                    )),
                  },
                  {
                    label: '전화번호',
                    value: inline(lead, 'phone', <ContactValue value={lead.phone} />, (props) => (
                      <InlineInput {...props} label="전화번호" maxLength={20} />
                    )),
                  },
                  {
                    label: '첫 연락 수단',
                    value: inline(lead, 'sourceOptionId', lead.source?.name ?? '-', (props) => (
                      <InlineSelect
                        {...props}
                        label="첫 연락 수단"
                        options={withEmpty('선택 안 함', optionChoices(sources, lead.source))}
                      />
                    )),
                  },
                  {
                    label: '카테고리',
                    value: inline(lead, 'categoryOptionId', lead.category?.name ?? '-', (props) => (
                      <InlineSelect
                        {...props}
                        label="카테고리"
                        options={withEmpty(
                          '선택 안 함',
                          optionChoices(categories, lead.category ?? undefined),
                        )}
                      />
                    )),
                  },
                  {
                    label: '추가 연락수단',
                    value: (
                      <Editable
                        editing={editingField === 'additionalContacts'}
                        onEdit={() => startEdit('additionalContacts')}
                        display={<AdditionalContactList lines={lead.additionalContacts} />}
                        editor={() => (
                          <InlineContacts
                            initial={valuesFrom(lead).additionalContacts}
                            channels={optionChoices(
                              contactChannels,
                              (lead.additionalContacts ?? []).map((line) => line.channel),
                            )}
                            pending={replace.isPending}
                            error={replace.error}
                            onSave={(additionalContacts) =>
                              replace.mutate(
                                toReplaceRequest({ ...valuesFrom(lead), additionalContacts }),
                                { onSuccess: () => setEditingField(null) },
                              )
                            }
                            onCancel={() => setEditingField(null)}
                          />
                        )}
                      />
                    ),
                    full: true,
                  },
                  {
                    label: '누적 거래액',
                    value:
                      lead.totalPaymentAmount > 0
                        ? `${formatCount(lead.totalPaymentAmount)}원`
                        : '-',
                  },
                  {
                    label: '웹사이트',
                    value: inline(
                      lead,
                      'websiteUrl',
                      lead.websiteUrl ? (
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
                      (props) => (
                        <InlineInput {...props} label="웹사이트" type="url" maxLength={2048} />
                      ),
                    ),
                    full: true,
                  },
                  {
                    label: '사업자등록번호',
                    value: inline(lead, 'businessNumber', lead.businessNumber ?? '-', (props) => (
                      <InlineInput {...props} label="사업자등록번호" maxLength={20} />
                    )),
                  },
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

              <div ref={memberLinkRef} className="scroll-mt-4">
                <MemberLinkSection lead={lead} />
              </div>

              <ContractSections
                lead={lead}
                onGoToMemberLink={() =>
                  memberLinkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              />

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-gray-900">
                    같은 회사 담당자 {lead.sameCompanyPeople.length}
                  </h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={isSearchingColleague}
                    onClick={() => setIsSearchingColleague((open) => !open)}
                  >
                    + 같은 회사 사람 추가
                  </Button>
                </div>
                {isSearchingColleague ? (
                  <ColleagueSearch
                    lead={lead}
                    onAddNew={() => setIsAddingColleague(true)}
                    onClose={() => setIsSearchingColleague(false)}
                  />
                ) : null}
                {lead.sameCompanyPeople.length === 0 ? (
                  <p className="text-sm text-gray-500">같은 회사로 적힌 다른 담당자가 없습니다.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
                    {lead.sameCompanyPeople.map((colleague) => (
                      <li key={colleague.id}>
                        <button
                          type="button"
                          onClick={() => onOpenLead(colleague.id)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-gray-50"
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-900">
                              {colleague.name ?? '-'}
                            </span>
                            <Badge tone={colleague.kind === 'CUSTOMER' ? 'main' : 'neutral'}>
                              {salesLeadKindLabel(colleague.kind)}
                            </Badge>
                          </span>
                          <span className="text-xs text-gray-500">{colleague.title ?? ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-gray-900">고정 메모</h3>
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                    수정
                  </Button>
                </div>
                {inline(
                  lead,
                  'memo',
                  lead.memo ? (
                    <p className="rounded-md bg-amber-50 p-3 text-sm whitespace-pre-wrap text-gray-900">
                      {lead.memo}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-500">고정 메모가 없습니다.</p>
                  ),
                  (props) => (
                    <InlineTextarea {...props} label="고정 메모" maxLength={10000} />
                  ),
                )}
              </section>
            </div>

            <TimelineNotes salesLeadId={lead.id} notes={lead.timelineNotes} />
          </div>
        </>
      )}
    </Modal>
  );
}

/**
 * 유료 광고 신청과 채용공고 등록 두 칸. 서버가 한 목록(`advertisementContracts`, 등록 역순)으로 주고 `source` 로 나눈다.
 * 유료 광고 신청은 반려를 아래로 접는다. 연결한 회원이 없으면 두 칸 위에 회원 연결을 안내한다.
 */
function ContractSections({
  lead,
  onGoToMemberLink,
}: {
  lead: AdminSalesLeadDetailResponse;
  onGoToMemberLink: () => void;
}) {
  const contracts = lead.advertisementContracts ?? [];
  const paid = contracts.filter((contract) => contract.source === 'APPLICATION_FORM');
  const postings = contracts.filter((contract) => contract.source === 'COMPANY_POSTING');
  const openPaid = paid.filter((contract) => contract.status !== 'REJECTED');
  const rejectedPaid = paid.filter((contract) => contract.status === 'REJECTED');
  const activeDealCount = lead.activeDeals?.length ?? 0;

  return (
    <>
      {lead.linkedMember ? null : (
        <Callout tone="info">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <p>오공고 회원을 연결하면 그 회원의 광고 신청과 채용공고 등록이 보입니다.</p>
              <p className="text-xs text-gray-500">
                비회원으로 낸 광고 신청은 그 이메일로 비즈니스 계정을 발급해야 회원에 붙어 보입니다.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={onGoToMemberLink}>
              회원 연결로 가기
            </Button>
          </div>
        </Callout>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-gray-900">유료 광고 신청 {paid.length}</h3>
          {activeDealCount > 0 ? <Badge tone="urgent">진행 중 {activeDealCount}</Badge> : null}
        </div>
        {paid.length === 0 ? (
          <p className="text-sm text-gray-500">유료 광고 신청이 없습니다.</p>
        ) : (
          <>
            {openPaid.length > 0 ? <ContractList contracts={openPaid} paid /> : null}
            {rejectedPaid.length > 0 ? (
              <details className="group">
                <summary className="cursor-pointer text-sm text-gray-500 select-none">
                  반려 {rejectedPaid.length}건
                </summary>
                <div className="pt-2">
                  <ContractList contracts={rejectedPaid} paid />
                </div>
              </details>
            ) : null}
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-bold text-gray-900">채용공고 등록 {postings.length}</h3>
        {postings.length === 0 ? (
          <p className="text-sm text-gray-500">채용공고 등록이 없습니다.</p>
        ) : (
          <ContractList contracts={postings} />
        )}
      </section>
    </>
  );
}

/**
 * 계약 줄. 공고명은 계약 상세로 새 탭에서 연다. 유료 광고 신청(`paid`)은 상태 배지를 달고, 승인은 결제 금액과 게시 기간,
 * 그 밖에는 예정 예산을 보인다. 채용공고 등록은 상태(공고 검수를 따른다)와 등록일만 보인다.
 *
 * 서버는 없는 금액·날짜를 `null` 로 준다. 생성 타입은 `undefined` 만 적어 둘 다 없음으로 본다(`== null`).
 */
function ContractList({
  contracts,
  paid = false,
}: {
  contracts: AdminSalesLeadContractResponse[];
  paid?: boolean;
}) {
  return (
    <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
      {contracts.map((contract) => (
        <li key={contract.contractId} className="flex items-center justify-between gap-3 px-3 py-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Link
              to={`/business/advertisement-contracts/${contract.contractId}`}
              target="_blank"
              className="truncate text-sm font-semibold text-gray-900 underline-offset-2 hover:underline"
            >
              {contract.recruitmentTitle}
            </Link>
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              {paid ? (
                <Badge tone={CONTRACT_STATUS_TONE[contract.status] ?? 'neutral'}>
                  {salesLeadDealStatusLabel(contract.status)}
                </Badge>
              ) : (
                <span>{salesLeadDealStatusLabel(contract.status)} ·</span>
              )}
              <span>{formatDate(contract.registeredAt)}</span>
            </span>
          </div>
          {paid ? <PaidContractAmount contract={contract} /> : null}
        </li>
      ))}
    </ul>
  );
}

/** 승인은 결제 금액과 게시 기간·상품 수, 그 밖에는 예정 예산. 0원은 0원으로 보인다. */
function PaidContractAmount({ contract }: { contract: AdminSalesLeadContractResponse }) {
  if (contract.status !== 'APPROVED') {
    return (
      <span className="shrink-0 text-sm text-gray-900">
        {contract.budgetAmount == null
          ? '예산 없음'
          : `예산 ${formatCount(contract.budgetAmount)}원`}
      </span>
    );
  }
  const { startDate, endDate } = contract;
  const period =
    startDate == null && endDate == null ? '기간 미정' : `${startDate ?? ''} ~ ${endDate ?? ''}`;
  return (
    <span className="flex shrink-0 flex-col items-end text-sm text-gray-900">
      <span>
        {contract.paymentAmount == null
          ? '결제 금액 미정'
          : `결제 ${formatCount(contract.paymentAmount)}원`}
      </span>
      <span className="text-xs text-gray-500">
        {period}
        {contract.productCount > 0 ? ` · 상품 ${contract.productCount}개` : ''}
      </span>
    </span>
  );
}

/**
 * 추가 연락수단 목록(`종류 · 값`). 값이 주소·이메일·전화 모양이면 누를 수 있다. 없으면 `-`.
 */
function AdditionalContactList({
  lines,
}: {
  lines: AdminSalesLeadDetailResponse['additionalContacts'] | null | undefined;
}) {
  if (!lines?.length) return <>-</>;
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, index) => (
        <li key={index} className="flex min-w-0 gap-1.5">
          <span className="shrink-0 text-gray-500">{line.channel.name} ·</span>
          <ContactValue value={line.value} />
        </li>
      ))}
    </ul>
  );
}

/**
 * 이메일·전화·추가 연락수단 값을 누를 수 있게 한다. 추가 연락수단 값은 링크드인 주소·이메일·전화·아이디가 섞인 글자라
 * 모양을 보고 고른다.
 */
function ContactValue({ value }: { value: string | undefined }) {
  if (!value) return <>-</>;
  const href = /^https?:\/\//.test(value)
    ? value
    : value.startsWith('www.')
      ? `https://${value}`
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
