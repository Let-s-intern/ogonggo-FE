import { useState, type FormEvent } from 'react';
import { Button, Callout, Field, Input, Modal, Select, Textarea } from '@ogonggo/ui';
import type {
  AdminSalesLeadDetailResponse,
  CreateAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';
import type { SalesLeadFormPrefill } from '@/entities/sales-lead/model/prefill';
import { useCustomerManagerOptions } from '@/entities/customer/api/useCustomers';
import {
  useCreateSalesLead,
  useReplaceSalesLead,
  useSalesLeadDuplicates,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_CATEGORY_OPTIONS,
  SALES_LEAD_CONTACT_CHANNEL_OPTIONS,
  SALES_LEAD_SOURCE_OPTIONS,
  SALES_LEAD_STAGE_OPTIONS,
} from '@/entities/sales-lead/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 폼 칸. 입력 그대로라 모두 문자열이고 빈 문자열은 값 없음이다. */
interface FormValues {
  companyName: string;
  name: string;
  title: string;
  contactChannel: string;
  contact: string;
  source: string;
  category: string;
  websiteUrl: string;
  businessNumber: string;
  stage: string;
  managerUserId: string;
  memo: string;
}

const EMPTY: FormValues = {
  companyName: '',
  name: '',
  title: '',
  contactChannel: '',
  contact: '',
  source: '',
  category: '',
  websiteUrl: '',
  businessNumber: '',
  stage: 'DISCOVERED',
  managerUserId: '',
  memo: '',
};

function valuesFrom(lead: AdminSalesLeadDetailResponse): FormValues {
  return {
    companyName: lead.companyName,
    name: lead.name ?? '',
    title: lead.title ?? '',
    contactChannel: lead.contactChannel ?? '',
    contact: lead.contact ?? '',
    source: lead.source ?? '',
    category: lead.category ?? '',
    websiteUrl: lead.websiteUrl ?? '',
    businessNumber: lead.businessNumber ?? '',
    stage: lead.stage,
    managerUserId: lead.manager ? String(lead.manager.userId) : '',
    memo: lead.memo ?? '',
  };
}

/**
 * 빈 칸은 보내지 않는다. 수정은 PUT(통째로 교체)이라 보내지 않은 선택 칸은 서버에서 지워진다 — 칸을 비우면 지우는
 * 것이 그래서 된다. 단계는 추가에서만 받는다. 수정(PUT)에는 단계가 없고 `PATCH .../stage` 로만 바꾼다. 선택지 값은 화면 선택지에서 오므로 스펙의 enum 과 같다.
 */
function toRequest(values: FormValues): CreateAdminSalesLeadRequest {
  const optional = (value: string) => (value.trim() ? value.trim() : undefined);
  return {
    companyName: values.companyName.trim(),
    name: values.name.trim(),
    title: optional(values.title),
    contactChannel: optional(
      values.contactChannel,
    ) as CreateAdminSalesLeadRequest['contactChannel'],
    contact: optional(values.contact),
    source: optional(values.source) as CreateAdminSalesLeadRequest['source'],
    category: optional(values.category) as CreateAdminSalesLeadRequest['category'],
    websiteUrl: optional(values.websiteUrl),
    businessNumber: optional(values.businessNumber),
    stage: values.stage as CreateAdminSalesLeadRequest['stage'],
    managerUserId: values.managerUserId ? Number(values.managerUserId) : undefined,
    memo: optional(values.memo),
  };
}

const withEmpty = (label: string, options: { value: string; label: string }[]) => [
  { value: '', label },
  ...options,
];

export interface SalesLeadFormModalProps {
  /** 있으면 수정, 없으면 추가다. */
  lead?: AdminSalesLeadDetailResponse;
  /** 추가할 때 미리 채울 값. 다른 화면의 값(비즈니스 회원)으로 리드를 만들 때 쓴다. 수정에서는 쓰지 않는다. */
  initialValues?: SalesLeadFormPrefill;
  onClose: () => void;
  /** 추가하면 만든 리드의 id 를 넘긴다. 목록이 그 리드 상세를 바로 연다. */
  onSaved?: (salesLeadId: number) => void;
}

/**
 * 리드 추가·수정(시안 ⑩). 서버 규칙대로 추가는 회사명·이름·단계가 필수, 수정은 이름을 비울 수 있고 단계는 받지 않는다.
 * 다음 일정은 이 폼에서 다루지 않는다 — 상세의 타임라인에 예정 메모로 남긴다.
 * 회사 자동완성·회원 후보 카드는 백엔드에서 뺐다(PR #172 `뺀 것`). 후보는 저장한 뒤 상세에서 본다.
 */
export function SalesLeadFormModal({
  lead,
  initialValues,
  onClose,
  onSaved,
}: SalesLeadFormModalProps) {
  const isEdit = lead !== undefined;
  const [values, setValues] = useState<FormValues>(
    lead ? valuesFrom(lead) : { ...EMPTY, ...initialValues },
  );
  const [touched, setTouched] = useState(false);
  const create = useCreateSalesLead();
  const replace = useReplaceSalesLead(lead?.id ?? 0);
  const mutation = isEdit ? replace : create;
  const { data: managerOptions } = useCustomerManagerOptions();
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

  const set = (key: keyof FormValues) => (value: string) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const companyError = touched && !values.companyName.trim() ? '회사명을 적어 주세요.' : undefined;
  const nameError =
    touched && !isEdit && !values.name.trim() ? '담당자 이름을 적어 주세요.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!values.companyName.trim() || (!isEdit && !values.name.trim())) return;
    const body = toRequest(values);
    if (isEdit) {
      const { stage: _stage, ...fields } = body;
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
      title={isEdit ? '리드 수정' : '리드 추가'}
      onClose={onClose}
      className="w-[min(44rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {duplicates && duplicates.length > 0 ? (
          <Callout tone="warning">
            같은 회사명·이름의 리드가 이미 {duplicates.length}건 있습니다. 그래도 저장할 수
            있습니다.
          </Callout>
        ) : null}
        <div className="grid grid-cols-2 gap-4">
          <Field label="회사명" htmlFor="lead-company" required error={companyError}>
            <Input
              id="lead-company"
              value={values.companyName}
              onChange={(event) => set('companyName')(event.target.value)}
              placeholder="예: 클래스101"
              maxLength={150}
            />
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
            <Field label="단계" htmlFor="lead-stage" required>
              <Select
                id="lead-stage"
                options={SALES_LEAD_STAGE_OPTIONS}
                value={values.stage}
                onChange={(event) => set('stage')(event.target.value)}
              />
            </Field>
          )}
          <Field label="담당자(오공고 관리자)" htmlFor="lead-manager">
            <Select
              id="lead-manager"
              options={withEmpty('선택 안 함', managers)}
              value={values.managerUserId}
              onChange={(event) => set('managerUserId')(event.target.value)}
            />
          </Field>
          <Field label="연락 채널" htmlFor="lead-channel">
            <Select
              id="lead-channel"
              options={withEmpty('선택 안 함', SALES_LEAD_CONTACT_CHANNEL_OPTIONS)}
              value={values.contactChannel}
              onChange={(event) => set('contactChannel')(event.target.value)}
            />
          </Field>
          <Field label="연락처 / 프로필 URL" htmlFor="lead-contact">
            <Input
              id="lead-contact"
              value={values.contact}
              onChange={(event) => set('contact')(event.target.value)}
              placeholder="이메일, 전화, 링크드인"
              maxLength={255}
            />
          </Field>
          <Field label="출처" htmlFor="lead-source">
            <Select
              id="lead-source"
              options={withEmpty('선택 안 함', SALES_LEAD_SOURCE_OPTIONS)}
              value={values.source}
              onChange={(event) => set('source')(event.target.value)}
            />
          </Field>
          <Field label="카테고리" htmlFor="lead-category">
            <Select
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
        </div>
        <Field label="메모" htmlFor="lead-memo">
          <Textarea
            id="lead-memo"
            rows={3}
            value={values.memo}
            onChange={(event) => set('memo')(event.target.value)}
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
            {mutation.isPending ? '저장 중' : isEdit ? '저장' : '리드 저장'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
