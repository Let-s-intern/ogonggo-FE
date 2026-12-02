import { useState, type FormEvent } from 'react';
import { Button, Callout, Field, Input, Modal, Select, Textarea } from '@ogonggo/ui';
import type { AdminCustomerDetailResponse, AdminCustomerRequest } from '@ogonggo/api/src/admin';
import {
  useCreateCustomer,
  useCustomerDuplicates,
  useCustomerManagerOptions,
  useReplaceCustomer,
} from '@/entities/customer/api/useCustomers';
import type { CustomerFormPrefill } from '@/entities/customer/model/prefill';
import {
  CUSTOMER_CATEGORY_OPTIONS,
  CUSTOMER_SOURCE_OPTIONS,
} from '@/entities/customer/model/labels';
import { CompanyNameCombobox } from './CompanyNameCombobox';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 폼 칸. 입력 그대로라 모두 문자열이고 빈 문자열은 값 없음이다. */
interface FormValues {
  companyName: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  source: string;
  category: string;
  managerUserId: string;
  memo: string;
}

const EMPTY: FormValues = {
  companyName: '',
  name: '',
  title: '',
  email: '',
  phone: '',
  source: '',
  category: '',
  managerUserId: '',
  memo: '',
};

function valuesFrom(customer: AdminCustomerDetailResponse): FormValues {
  return {
    companyName: customer.companyName,
    name: customer.name ?? '',
    title: customer.title ?? '',
    email: customer.email ?? '',
    phone: customer.phone ?? '',
    source: customer.source ?? '',
    category: customer.category ?? '',
    managerUserId: customer.manager ? String(customer.manager.userId) : '',
    memo: customer.memo ?? '',
  };
}

/**
 * 빈 칸은 보내지 않는다. 수정은 PUT(통째로 교체)이라 보내지 않은 선택 칸은 서버에서 지워진다 — 칸을 비우면 지우는
 * 것이 그래서 된다. 선택지 값은 화면 선택지에서 오므로 스펙의 enum 과 같다.
 */
function toRequest(values: FormValues): AdminCustomerRequest {
  const optional = (value: string) => (value.trim() ? value.trim() : undefined);
  return {
    companyName: values.companyName.trim(),
    name: values.name.trim(),
    title: optional(values.title),
    email: optional(values.email),
    phone: optional(values.phone),
    source: optional(values.source) as AdminCustomerRequest['source'],
    category: optional(values.category) as AdminCustomerRequest['category'],
    managerUserId: values.managerUserId ? Number(values.managerUserId) : undefined,
    memo: optional(values.memo),
  };
}

const withEmpty = (label: string, options: { value: string; label: string }[]) => [
  { value: '', label },
  ...options,
];

export interface CustomerFormModalProps {
  /** 있으면 수정, 없으면 추가다. */
  customer?: AdminCustomerDetailResponse;
  /** 추가할 때 회사명을 미리 채운다. 같은 회사 사람을 더할 때 쓴다. */
  initialCompanyName?: string;
  /** 추가할 때 회사명을 고치지 못하게 한다. 같은 회사 사람 추가에서 `initialCompanyName` 과 함께 쓴다. */
  companyNameLocked?: boolean;
  /** 추가할 때 미리 채울 값. 비즈니스 회원·리드의 값으로 고객사를 만들 때 쓴다. `initialCompanyName` 보다 앞선다. */
  initialValues?: CustomerFormPrefill;
  onClose: () => void;
  /** 추가하면 만든 고객사의 id 를 넘긴다. 목록이 그 고객사 상세를 바로 연다. */
  onSaved?: (customerId: number) => void;
}

/**
 * 고객사 추가·수정. 서버 규칙대로 회사명과 이름이 필수다. 같은 회사 사람 추가는 회사명을 채워 같은 폼으로 연다 —
 * 회사는 글자로만 있어 서버가 회사 중복을 막지 않는다.
 */
export function CustomerFormModal({
  customer,
  initialCompanyName,
  companyNameLocked = false,
  initialValues,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const isEdit = customer !== undefined;
  const locked = !isEdit && companyNameLocked;
  const [values, setValues] = useState<FormValues>(
    customer
      ? valuesFrom(customer)
      : { ...EMPTY, companyName: initialCompanyName ?? '', ...initialValues },
  );
  const [touched, setTouched] = useState(false);
  const create = useCreateCustomer();
  const replace = useReplaceCustomer(customer?.id ?? 0);
  const mutation = isEdit ? replace : create;
  const { data: managerOptions } = useCustomerManagerOptions();
  // 채워서 연 폼만 중복을 알린다. 알리기만 하고 저장은 막지 않는다(서버도 막지 않는다).
  const { data: duplicates } = useCustomerDuplicates(
    values.companyName,
    values.name,
    !isEdit && initialValues !== undefined,
  );

  // 담당자가 선택지(관리자 100명까지)에 없어도 현재 값을 잃지 않게 한 칸을 더한다.
  const managers = [...(managerOptions ?? [])];
  if (customer?.manager && !managers.some((option) => option.value === values.managerUserId)) {
    managers.push({
      value: String(customer.manager.userId),
      label: customer.manager.name ?? `회원 ${customer.manager.userId}`,
    });
  }

  const set = (key: keyof FormValues) => (value: string) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const companyError = touched && !values.companyName.trim() ? '회사명을 적어 주세요.' : undefined;
  const nameError = touched && !values.name.trim() ? '담당자 이름을 적어 주세요.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!values.companyName.trim() || !values.name.trim()) return;
    const body = toRequest(values);
    if (isEdit) {
      replace.mutate(body, { onSuccess: () => onClose() });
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
      title={isEdit ? '고객사 수정' : '고객사 추가'}
      onClose={onClose}
      className="w-[min(44rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {duplicates && duplicates.length > 0 ? (
          <Callout tone="warning">
            같은 회사명·이름의 고객사가 이미 {duplicates.length}건 있습니다. 그래도 저장할 수
            있습니다.
          </Callout>
        ) : null}
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="회사명"
            htmlFor="customer-company"
            required
            error={companyError}
            hint={locked ? '같은 회사 사람을 추가해서 고칠 수 없습니다.' : undefined}
          >
            {locked ? (
              <Input
                id="customer-company"
                value={values.companyName}
                readOnly
                className="bg-gray-50 text-gray-600"
              />
            ) : isEdit ? (
              <Input
                id="customer-company"
                value={values.companyName}
                onChange={(event) => set('companyName')(event.target.value)}
                placeholder="예: 클래스101"
                maxLength={150}
              />
            ) : (
              <CompanyNameCombobox
                id="customer-company"
                value={values.companyName}
                onChange={set('companyName')}
                placeholder="예: 클래스101"
                maxLength={150}
              />
            )}
          </Field>
          <Field label="담당자 이름" htmlFor="customer-name" required error={nameError}>
            <Input
              id="customer-name"
              value={values.name}
              onChange={(event) => set('name')(event.target.value)}
              maxLength={50}
            />
          </Field>
          <Field label="직함" htmlFor="customer-title">
            <Input
              id="customer-title"
              value={values.title}
              onChange={(event) => set('title')(event.target.value)}
              placeholder="예: 마케팅 팀장"
              maxLength={50}
            />
          </Field>
          <Field label="이메일" htmlFor="customer-email">
            <Input
              id="customer-email"
              type="email"
              value={values.email}
              onChange={(event) => set('email')(event.target.value)}
              maxLength={255}
            />
          </Field>
          <Field label="전화번호" htmlFor="customer-phone">
            <Input
              id="customer-phone"
              value={values.phone}
              onChange={(event) => set('phone')(event.target.value)}
              placeholder="010-0000-0000"
              maxLength={20}
            />
          </Field>
          <Field label="담당자(오공고 관리자)" htmlFor="customer-manager">
            <Select
              className="w-full"
              id="customer-manager"
              options={withEmpty('선택 안 함', managers)}
              value={values.managerUserId}
              onChange={(event) => set('managerUserId')(event.target.value)}
            />
          </Field>
          <Field label="유입 경로" htmlFor="customer-source">
            <Select
              className="w-full"
              id="customer-source"
              options={withEmpty('선택 안 함', CUSTOMER_SOURCE_OPTIONS)}
              value={values.source}
              onChange={(event) => set('source')(event.target.value)}
            />
          </Field>
          <Field label="카테고리" htmlFor="customer-category">
            <Select
              className="w-full"
              id="customer-category"
              options={withEmpty('선택 안 함', CUSTOMER_CATEGORY_OPTIONS)}
              value={values.category}
              onChange={(event) => set('category')(event.target.value)}
            />
          </Field>
        </div>
        <Field label="고정 메모" htmlFor="customer-memo">
          <Textarea
            id="customer-memo"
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
            {mutation.isPending ? '저장 중' : isEdit ? '저장' : '고객사 저장'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
