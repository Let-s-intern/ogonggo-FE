import { useState, type FormEvent } from 'react';
import { Button, Callout, Field, Input, Modal, Select, Textarea } from '@ogonggo/ui';
import type {
  AdminSalesLeadDetailResponse,
  AdminSalesOptionRefResponse,
  CreateAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';
import type { SalesLeadFormPrefill } from '@/entities/sales-lead/model/prefill';
import {
  useCreateSalesLead,
  useReplaceSalesLead,
  useSalesLeadDuplicates,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_CATEGORY_OPTIONS,
  SALES_LEAD_KIND_OPTIONS,
  salesLeadKindLabel,
} from '@/entities/sales-lead/model/labels';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import {
  fixedFirstStage,
  salesOptionChoices,
  type SalesOption,
} from '@/entities/sales-option/model/options';
import { CompanyNameCombobox } from './CompanyNameCombobox';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 폼 칸. 입력 그대로라 모두 문자열이고 빈 문자열은 값 없음이다. 연락 수단·출처·단계는 옵션 id 를 글자로 담는다(선택 칸
 * 값이 글자라서). 단계의 빈 문자열은 "아직 고르지 않음"이고, 그때는 옵션 목록의 고정 첫 단계를 보여 주고 보낸다.
 */
interface FormValues {
  kind: string;
  companyName: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  contactChannelOptionId: string;
  contact: string;
  sourceOptionId: string;
  category: string;
  websiteUrl: string;
  businessNumber: string;
  stageOptionId: string;
  managerUserId: string;
  memo: string;
}

const EMPTY: FormValues = {
  kind: 'LEAD',
  companyName: '',
  name: '',
  title: '',
  email: '',
  phone: '',
  contactChannelOptionId: '',
  contact: '',
  sourceOptionId: '',
  category: '',
  websiteUrl: '',
  businessNumber: '',
  stageOptionId: '',
  managerUserId: '',
  memo: '',
};

const optionIdText = (ref: AdminSalesOptionRefResponse | undefined) => (ref ? String(ref.id) : '');

function valuesFrom(lead: AdminSalesLeadDetailResponse): FormValues {
  return {
    kind: lead.kind,
    companyName: lead.companyName,
    name: lead.name ?? '',
    title: lead.title ?? '',
    email: lead.email ?? '',
    phone: lead.phone ?? '',
    contactChannelOptionId: optionIdText(lead.contactChannel),
    contact: lead.contact ?? '',
    sourceOptionId: optionIdText(lead.source),
    category: lead.category ?? '',
    websiteUrl: lead.websiteUrl ?? '',
    businessNumber: lead.businessNumber ?? '',
    stageOptionId: optionIdText(lead.stage),
    managerUserId: lead.manager ? String(lead.manager.userId) : '',
    memo: lead.memo ?? '',
  };
}

/**
 * 빈 칸은 보내지 않는다. 수정은 PUT(통째로 교체)이라 보내지 않은 선택 칸은 서버에서 지워진다 — 칸을 비우면 지우는
 * 것이 그래서 된다. 옵션은 id 글자를 숫자로 바꿔 보낸다. 구분·단계는 추가에서만 쓰고, 수정에서는 부르는 쪽이 뺀다.
 */
function toRequest(values: FormValues): CreateAdminSalesLeadRequest {
  const optional = (value: string) => (value.trim() ? value.trim() : undefined);
  const optionId = (value: string) => (value ? Number(value) : undefined);
  return {
    kind: values.kind as CreateAdminSalesLeadRequest['kind'],
    companyName: values.companyName.trim(),
    name: values.name.trim(),
    title: optional(values.title),
    email: optional(values.email),
    phone: optional(values.phone),
    contactChannelOptionId: optionId(values.contactChannelOptionId),
    contact: optional(values.contact),
    sourceOptionId: optionId(values.sourceOptionId),
    category: optional(values.category) as CreateAdminSalesLeadRequest['category'],
    websiteUrl: optional(values.websiteUrl),
    businessNumber: optional(values.businessNumber),
    stageOptionId: optionId(values.stageOptionId),
    managerUserId: optionId(values.managerUserId),
    memo: optional(values.memo),
  };
}

const withEmpty = (label: string, options: { value: string; label: string }[]) => [
  { value: '', label },
  ...options,
];

/**
 * 옵션 선택지. 행의 지금 값(`{ id, name }`)이 목록에 없으면 그 이름으로 한 칸을 더한다. 쓰는 옵션은 서버가 지우지 못하게
 * 막아 대개는 목록에 있지만, 목록을 아직 못 읽었거나 폼을 연 사이에 지워지면 없다. 없는 값을 네이티브 select 에 주면 첫
 * 칸(선택 안 함)이 보이고, 그대로 저장하면 PUT 이 그 값을 지운다 — 운영자가 고르지 않은 변경이라 막는다.
 */
function optionChoices(
  options: SalesOption[] | undefined,
  current: AdminSalesOptionRefResponse | undefined,
) {
  const choices = salesOptionChoices(options ?? []);
  if (current && !choices.some((choice) => choice.value === String(current.id))) {
    choices.push({ value: String(current.id), label: current.name });
  }
  return choices;
}

export interface SalesLeadFormModalProps {
  /** 있으면 수정, 없으면 추가다. 리드든 고객사든 같은 폼이다. */
  lead?: AdminSalesLeadDetailResponse;
  /**
   * 추가할 때 미리 채울 값. 비즈니스 회원의 값으로 만들 때(`salesLeadPrefillFromMember`)와 같은 회사 사람을 더할 때
   * (`{ companyName, kind }`) 쓴다. 수정에서는 쓰지 않는다.
   */
  initialValues?: SalesLeadFormPrefill;
  /** 추가할 때 회사명을 고치지 못하게 한다. 같은 회사 사람 추가에서 `initialValues.companyName` 과 함께 쓴다. */
  companyNameLocked?: boolean;
  onClose: () => void;
  /** 추가하면 만든 행의 id 를 넘긴다. 목록이 그 상세를 바로 연다. */
  onSaved?: (salesLeadId: number) => void;
}

/**
 * 리드·고객사 추가·수정. 둘은 한 표(`kind`)라 폼도 하나다. 서버 규칙대로 추가는 회사명·이름이 필수, 수정은 이름을 비울
 * 수 있다. 구분과 단계는 추가에서만 고른다 — 수정(PUT)은 둘을 받지 않고, 구분은 상세의 구분 바꾸기 버튼으로, 단계는
 * 상세의 단계 선택으로 바꾼다(그래야 상태변경 메모가 남는다).
 * 다음 일정은 이 폼에서 다루지 않는다 — 상세의 타임라인에 예정 메모로 남긴다.
 */
export function SalesLeadFormModal({
  lead,
  initialValues,
  companyNameLocked = false,
  onClose,
  onSaved,
}: SalesLeadFormModalProps) {
  const isEdit = lead !== undefined;
  const locked = !isEdit && companyNameLocked;
  const [values, setValues] = useState<FormValues>(
    lead ? valuesFrom(lead) : { ...EMPTY, ...initialValues },
  );
  const [touched, setTouched] = useState(false);
  const create = useCreateSalesLead();
  const replace = useReplaceSalesLead(lead?.id ?? 0);
  const mutation = isEdit ? replace : create;
  const { data: managerOptions } = useSalesManagerOptions();
  const { data: stages } = useSalesOptions('STAGE');
  const { data: sources } = useSalesOptions('SOURCE');
  const { data: contactChannels } = useSalesOptions('CONTACT_CHANNEL');
  // 채워서 연 폼만 중복을 알린다. 알리기만 하고 저장은 막지 않는다(서버도 막지 않는다).
  const { data: duplicates } = useSalesLeadDuplicates(
    values.companyName,
    values.name,
    !isEdit && initialValues !== undefined,
  );

  // 담당자가 선택지(관리자 100명까지)에 없어도 현재 값을 잃지 않게 한 칸을 더한다.
  const managers = [...(managerOptions ?? [])];
  if (lead?.manager && !managers.some((option) => option.value === values.managerUserId)) {
    managers.push({
      value: String(lead.manager.userId),
      label: lead.manager.name ?? `회원 ${lead.manager.userId}`,
    });
  }

  // 단계를 고르지 않았으면 고정 첫 단계(시작 전)다. 목록을 읽기 전이면 비어 있고, 그대로 저장해도 서버가 같은 단계로 넣는다.
  const stageOptionId = values.stageOptionId || String(fixedFirstStage(stages ?? [])?.id ?? '');

  const kindLabel = salesLeadKindLabel(values.kind);
  const set = (key: keyof FormValues) => (value: string) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const companyError = touched && !values.companyName.trim() ? '회사명을 적어 주세요.' : undefined;
  const nameError =
    touched && !isEdit && !values.name.trim() ? '담당자 이름을 적어 주세요.' : undefined;

  // 리드·고객사를 함께 센다. 같은 사람이 구분만 달리 두 번 들어가는 것도 중복이라 어느 쪽에 있는지 보여 준다.
  const duplicateSummary = SALES_LEAD_KIND_OPTIONS.map((option) => ({
    label: option.label,
    count: (duplicates ?? []).filter((row) => row.kind === option.value).length,
  }))
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => `${label} ${count}건`)
    .join(', ');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!values.companyName.trim() || (!isEdit && !values.name.trim())) return;
    const body = toRequest({ ...values, stageOptionId });
    if (isEdit) {
      const { kind: _kind, stageOptionId: _stage, ...fields } = body;
      replace.mutate({ ...fields, name: fields.name || undefined }, { onSuccess: () => onClose() });
    } else {
      create.mutate(body, {
        onSuccess: (created) => {
          if (created) onSaved?.(created.id);
          onClose();
        },
      });
    }
  };

  return (
    <Modal
      open
      title={`${kindLabel} ${isEdit ? '수정' : '추가'}`}
      onClose={onClose}
      className="w-[min(44rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {duplicateSummary ? (
          <Callout tone="warning">
            같은 회사명·이름의 {duplicateSummary}이 이미 있습니다. 그래도 저장할 수 있습니다.
          </Callout>
        ) : null}
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="회사명"
            htmlFor="lead-company"
            required
            error={companyError}
            hint={locked ? '같은 회사 사람을 추가해서 고칠 수 없습니다.' : undefined}
          >
            {locked ? (
              <Input
                id="lead-company"
                value={values.companyName}
                readOnly
                className="bg-gray-50 text-gray-600"
              />
            ) : isEdit ? (
              <Input
                id="lead-company"
                value={values.companyName}
                onChange={(event) => set('companyName')(event.target.value)}
                placeholder="예: 클래스101"
                maxLength={150}
              />
            ) : (
              <CompanyNameCombobox
                id="lead-company"
                value={values.companyName}
                onChange={set('companyName')}
                placeholder="예: 클래스101"
                maxLength={150}
              />
            )}
          </Field>
          <Field label="담당자 이름" htmlFor="lead-name" required={!isEdit} error={nameError}>
            <Input
              id="lead-name"
              value={values.name}
              onChange={(event) => set('name')(event.target.value)}
              maxLength={50}
            />
          </Field>
          <Field label="직함" htmlFor="lead-title">
            <Input
              id="lead-title"
              value={values.title}
              onChange={(event) => set('title')(event.target.value)}
              placeholder="예: 마케팅 팀장"
              maxLength={50}
            />
          </Field>
          {isEdit ? null : (
            <Field label="구분" htmlFor="lead-kind" required>
              <Select
                className="w-full"
                id="lead-kind"
                options={SALES_LEAD_KIND_OPTIONS}
                value={values.kind}
                onChange={(event) => set('kind')(event.target.value)}
              />
            </Field>
          )}
          <Field label="이메일" htmlFor="lead-email">
            <Input
              id="lead-email"
              type="email"
              value={values.email}
              onChange={(event) => set('email')(event.target.value)}
              maxLength={255}
            />
          </Field>
          <Field label="전화번호" htmlFor="lead-phone">
            <Input
              id="lead-phone"
              value={values.phone}
              onChange={(event) => set('phone')(event.target.value)}
              placeholder="010-0000-0000"
              maxLength={20}
            />
          </Field>
          <Field label="연락 수단" htmlFor="lead-channel">
            <Select
              className="w-full"
              id="lead-channel"
              options={withEmpty(
                '선택 안 함',
                optionChoices(contactChannels, lead?.contactChannel),
              )}
              value={values.contactChannelOptionId}
              onChange={(event) => set('contactChannelOptionId')(event.target.value)}
            />
          </Field>
          <Field label="기타 연락처" htmlFor="lead-contact">
            <Input
              id="lead-contact"
              value={values.contact}
              onChange={(event) => set('contact')(event.target.value)}
              placeholder="예: 링크드인 프로필 URL"
              maxLength={255}
            />
          </Field>
          <Field label="출처" htmlFor="lead-source">
            <Select
              className="w-full"
              id="lead-source"
              options={withEmpty('선택 안 함', optionChoices(sources, lead?.source))}
              value={values.sourceOptionId}
              onChange={(event) => set('sourceOptionId')(event.target.value)}
            />
          </Field>
          <Field label="카테고리" htmlFor="lead-category">
            <Select
              className="w-full"
              id="lead-category"
              options={withEmpty('선택 안 함', SALES_LEAD_CATEGORY_OPTIONS)}
              value={values.category}
              onChange={(event) => set('category')(event.target.value)}
            />
          </Field>
          <Field label="웹사이트" htmlFor="lead-website">
            <Input
              id="lead-website"
              type="url"
              value={values.websiteUrl}
              onChange={(event) => set('websiteUrl')(event.target.value)}
              placeholder="https://"
              maxLength={2048}
            />
          </Field>
          <Field label="사업자등록번호" htmlFor="lead-business-number" hint="선택">
            <Input
              id="lead-business-number"
              value={values.businessNumber}
              onChange={(event) => set('businessNumber')(event.target.value)}
              maxLength={20}
            />
          </Field>
          {isEdit ? null : (
            <Field label="단계" htmlFor="lead-stage" required>
              <Select
                className="w-full"
                id="lead-stage"
                options={salesOptionChoices(stages ?? [])}
                value={stageOptionId}
                onChange={(event) => set('stageOptionId')(event.target.value)}
              />
            </Field>
          )}
          <Field label="담당자(오공고 관리자)" htmlFor="lead-manager">
            <Select
              className="w-full"
              id="lead-manager"
              options={withEmpty('선택 안 함', managers)}
              value={values.managerUserId}
              onChange={(event) => set('managerUserId')(event.target.value)}
            />
          </Field>
        </div>
        <Field label="고정 메모" htmlFor="lead-memo">
          <Textarea
            id="lead-memo"
            rows={3}
            value={values.memo}
            onChange={(event) => set('memo')(event.target.value)}
            maxLength={10000}
          />
        </Field>

        {mutation.isError ? (
          <Callout tone="error">
            {serverErrorMessage(mutation.error) ??
              '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
          </Callout>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? '저장 중' : isEdit ? '저장' : `${kindLabel} 저장`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
