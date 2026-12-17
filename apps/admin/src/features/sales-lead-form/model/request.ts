import type {
  AdminSalesLeadDetailResponse,
  AdminSalesOptionRefResponse,
  CreateAdminSalesLeadRequest,
  ReplaceAdminSalesLeadRequest,
} from '@ogonggo/api/src/admin';

/** 추가 연락수단 한 줄. 종류는 추가 연락수단 옵션 id 글자이고, 빈 글자는 아직 고르지 않은 줄이다. */
export interface SalesLeadContactLine {
  channelOptionId: string;
  value: string;
}

/** 한 사람에 둘 수 있는 추가 연락수단 줄 수(서버 한도). */
export const MAX_ADDITIONAL_CONTACTS = 20;

/**
 * 폼 칸. 입력 그대로라 추가 연락수단 말고는 모두 문자열이고 빈 문자열은 값 없음이다. 첫 연락 수단·카테고리·단계는 옵션 id 를
 * 글자로 담는다(선택 칸 값이 글자라서). 첫 연락 수단·카테고리는 세일즈 화면에 칸이 없다. 수정에서 지금 값을 그대로 다시 보내
 * 서버 값이 지워지지 않게 하려고 담는다(카테고리는 2026-12-17 리드 표 사용자 열 `카테고리`로 옮김). 단계는 딜로 옮겨 폼에 칸이 없다. 비어 있으면 보내지 않고 서버가 고정 첫 단계로
 * 넣는다(AI 비서의 리드 만들기만 채운다).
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
  additionalContacts: SalesLeadContactLine[];
  sourceOptionId: string;
  categoryOptionId: string;
  websiteUrl: string;
  businessNumber: string;
  stageOptionId: string;
  managerUserId: string;
  memo: string;
}

/** 글자 하나인 칸. 상세의 더블클릭 수정이 칸 하나를 이 이름으로 고친다. */
export type SalesLeadTextKey = Exclude<keyof SalesLeadFormValues, 'additionalContacts'>;

const optionIdText = (ref: AdminSalesOptionRefResponse | undefined) => (ref ? String(ref.id) : '');

export function valuesFrom(lead: AdminSalesLeadDetailResponse): SalesLeadFormValues {
  return {
    kind: lead.kind,
    companyName: lead.companyName,
    name: lead.name ?? '',
    title: lead.title ?? '',
    email: lead.email ?? '',
    phone: lead.phone ?? '',
    additionalContacts: (lead.additionalContacts ?? []).map((line) => ({
      channelOptionId: String(line.channel.id),
      value: line.value,
    })),
    sourceOptionId: optionIdText(lead.source),
    categoryOptionId: optionIdText(lead.category ?? undefined),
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
 *
 * 추가 연락수단은 늘 보낸다. 서버는 이 칸을 보내지 않으면 그대로 두고, 보내면 목록을 통째로 바꾼다(빈 배열이면 모두
 * 지운다). 종류를 고르지 않았거나 값이 빈 줄은 아직 덜 적은 줄이라 보내지 않는다.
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
    additionalContacts: values.additionalContacts
      .filter((line) => line.channelOptionId && line.value.trim())
      .map((line) => ({ channelOptionId: Number(line.channelOptionId), value: line.value.trim() })),
    sourceOptionId: optionId(values.sourceOptionId),
    categoryOptionId: optionId(values.categoryOptionId),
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
