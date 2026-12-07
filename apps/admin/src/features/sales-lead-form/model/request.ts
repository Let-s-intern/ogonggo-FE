import type {
  AdminSalesLeadDetailResponse,
  AdminSalesOptionRefResponse,
  CreateAdminSalesLeadRequest,
  ReplaceAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';

/**
 * 폼 칸. 입력 그대로라 모두 문자열이고 빈 문자열은 값 없음이다. 연락 수단·출처·단계는 옵션 id 를 글자로 담는다(선택 칸
 * 값이 글자라서). 단계의 빈 문자열은 "아직 고르지 않음"이고, 그때는 옵션 목록의 고정 첫 단계를 보여 주고 보낸다.
 *
 * 폼 모달과 상세의 더블클릭 수정이 함께 쓴다. 더블클릭 수정은 지금 상세 값(`valuesFrom`)에서 칸 하나만 바꿔 같은 규칙
 * (`toReplaceRequest`)으로 보낸다 — 수정은 PUT(통째로 교체)이라 규칙이 둘로 갈라지면 한쪽에서 다른 칸이 지워진다.
 */
export interface SalesLeadFormValues {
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

const optionIdText = (ref: AdminSalesOptionRefResponse | undefined) => (ref ? String(ref.id) : '');

export function valuesFrom(lead: AdminSalesLeadDetailResponse): SalesLeadFormValues {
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
 * 것이 그래서 된다. 옵션은 id 글자를 숫자로 바꿔 보낸다. 구분·단계는 추가에서만 쓰고, 수정은 `toReplaceRequest` 가 뺀다.
 */
export function toRequest(values: SalesLeadFormValues): CreateAdminSalesLeadRequest {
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

/** 수정 요청. 수정(PUT)은 구분·단계를 받지 않아 빼고, 수정은 이름을 비울 수 있어 빈 이름은 보내지 않는다. */
export function toReplaceRequest(values: SalesLeadFormValues): ReplaceAdminSalesLeadRequest {
  const { kind: _kind, stageOptionId: _stage, ...fields } = toRequest(values);
  return { ...fields, name: fields.name || undefined };
}
