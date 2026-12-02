import type {
  AdminCompanyMemberDetailResponse,
  AdminSalesLeadDetailResponse,
} from '@ogonggo/api/src/admin';
import { salesLeadContactChannelLabel } from '@/entities/sales-lead/model/labels';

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

/** 고객사 폼 채움에 쓰는 리드 칸. */
export type CustomerSourceLead = Pick<
  AdminSalesLeadDetailResponse,
  'companyName' | 'name' | 'title' | 'contactChannel' | 'contact' | 'source' | 'category' | 'memo'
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

/**
 * 리드를 고객사 폼 값으로 바꾼다. 고객사에는 연락 채널 칸이 없다. 이메일이면 이메일 칸으로, 전화면 전화번호 칸으로
 * 옮기고, 링크드인·기타는 메모 끝에 `연락처(링크드인): …` 한 줄로 붙인다.
 */
export function customerPrefillFromLead(lead: CustomerSourceLead): CustomerFormPrefill {
  const prefill: CustomerFormPrefill = {
    companyName: lead.companyName,
    name: lead.name ?? '',
    title: lead.title ?? '',
    source: lead.source ?? '',
    category: lead.category ?? '',
    memo: lead.memo ?? '',
  };
  if (!lead.contact) return prefill;
  if (lead.contactChannel === 'EMAIL') return { ...prefill, email: lead.contact };
  if (lead.contactChannel === 'PHONE') return { ...prefill, phone: lead.contact };
  const channel = lead.contactChannel
    ? `(${salesLeadContactChannelLabel(lead.contactChannel)})`
    : '';
  const line = `연락처${channel}: ${lead.contact}`;
  return { ...prefill, memo: prefill.memo ? `${prefill.memo}\n${line}` : line };
}
