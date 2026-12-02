import type { AdminCompanyMemberDetailResponse } from '@ogonggo/api/src/admin';

/** 리드 폼에 미리 채울 값. 폼 칸과 같은 이름이고 모두 문자열이다. 적지 않은 칸은 폼의 기본값을 쓴다. */
export interface SalesLeadFormPrefill {
  companyName?: string;
  name?: string;
  title?: string;
  contactChannel?: string;
  contact?: string;
  websiteUrl?: string;
  businessNumber?: string;
  stage?: string;
}

/** 리드 폼 채움에 쓰는 기업 회원 칸. */
export type SalesLeadSourceMember = Pick<
  AdminCompanyMemberDetailResponse,
  | 'organizationName'
  | 'managerName'
  | 'managerTitle'
  | 'notificationEmail'
  | 'email'
  | 'homepageUrl'
  | 'businessNumber'
>;

/**
 * 비즈니스 회원을 리드 폼 값으로 바꾼다. 연락처는 알림 이메일이 있으면 그것을, 없으면 로그인 이메일을 쓴다.
 * 단계는 처음 단계(발굴)다.
 */
export function salesLeadPrefillFromMember(member: SalesLeadSourceMember): SalesLeadFormPrefill {
  const contact = member.notificationEmail || member.email;
  return {
    companyName: member.organizationName ?? '',
    name: member.managerName ?? '',
    title: member.managerTitle ?? '',
    contactChannel: contact ? 'EMAIL' : '',
    contact: contact ?? '',
    websiteUrl: member.homepageUrl ?? '',
    businessNumber: member.businessNumber ?? '',
    stage: 'DISCOVERED',
  };
}
