import type { AdminCompanyMemberDetailResponse } from '@ogonggo/api/src/admin';

/** 고객사 폼에 미리 채울 값. 폼 칸과 같은 이름이고 모두 문자열이다. 적지 않은 칸은 폼의 기본값을 쓴다. */
export interface CustomerFormPrefill {
  companyName?: string;
  name?: string;
  title?: string;
  email?: string;
  phone?: string;
  source?: string;
  category?: string;
  memo?: string;
}

/** 고객사 폼 채움에 쓰는 기업 회원 칸. */
export type CustomerSourceMember = Pick<
  AdminCompanyMemberDetailResponse,
  | 'organizationName'
  | 'managerName'
  | 'managerTitle'
  | 'notificationEmail'
  | 'email'
  | 'managerPhone'
>;

/** 비즈니스 회원을 고객사 폼 값으로 바꾼다. 이메일은 알림 이메일이 있으면 그것을, 없으면 로그인 이메일을 쓴다. */
export function customerPrefillFromMember(member: CustomerSourceMember): CustomerFormPrefill {
  return {
    companyName: member.organizationName ?? '',
    name: member.managerName ?? '',
    title: member.managerTitle ?? '',
    email: member.notificationEmail || member.email || '',
    phone: member.managerPhone ?? '',
  };
}
