import type {
  AdminCompanyMemberDetailResponse,
  CreateAdminSalesLeadRequestKind,
} from '@ogonggo/api/src/admin';

/**
 * 리드·고객사 폼에 미리 채울 값. 폼 칸과 같은 이름이고 모두 문자열이다. 적지 않은 칸은 폼의 기본값을 쓴다 — 단계는 폼이
 * 옵션 목록의 고정 첫 단계(시작 전)로 채운다.
 */
export interface SalesLeadFormPrefill {
  kind?: string;
  companyName?: string;
  name?: string;
  title?: string;
  email?: string;
  phone?: string;
  websiteUrl?: string;
  businessNumber?: string;
}

/** 폼 채움에 쓰는 기업 회원 칸. */
export type SalesLeadSourceMember = Pick<
  AdminCompanyMemberDetailResponse,
  | 'organizationName'
  | 'managerName'
  | 'managerTitle'
  | 'notificationEmail'
  | 'email'
  | 'managerPhone'
  | 'homepageUrl'
  | 'businessNumber'
>;

/**
 * 비즈니스 회원을 리드·고객사 폼 값으로 바꾼다. 같은 회원으로 리드도 고객사도 만들 수 있어 구분을 받는다. 이메일은 알림
 * 이메일이 있으면 그것을, 없으면 로그인 이메일을 쓴다.
 */
export function salesLeadPrefillFromMember(
  member: SalesLeadSourceMember,
  kind: CreateAdminSalesLeadRequestKind,
): SalesLeadFormPrefill {
  return {
    kind,
    companyName: member.organizationName ?? '',
    name: member.managerName ?? '',
    title: member.managerTitle ?? '',
    email: member.notificationEmail || member.email || '',
    phone: member.managerPhone ?? '',
    websiteUrl: member.homepageUrl ?? '',
    businessNumber: member.businessNumber ?? '',
  };
}
