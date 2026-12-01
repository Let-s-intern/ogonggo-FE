import { enumOptions, type EnumName } from '@ogonggo/api';

/**
 * 백엔드 리드 CSV 가져오기(LC-3686)가 받는 양식의 열. 열 이름이 그대로 CSV 헤더다. 회사명만 필수이고, 양식에 없는 열이 있으면
 * 서버가 거절한다. 선택지 칸은 화면 라벨과 enum 이름을 모두 받는다. 날짜는 `YYYY-MM-DD`·`YYYY.MM.DD`·`YYYY/MM/DD`.
 *
 * 순서는 백엔드 PR 의 `CSV 양식` 그대로다. 정적 양식 파일(`public/sales-lead-template.csv`)과 같다.
 */
export interface CsvTemplateField {
  key: string;
  required?: boolean;
  /** 선택지 칸이면 그 enum. */
  enumName?: EnumName;
  date?: boolean;
  /** 헤더 자동 매칭에 쓰는 다른 이름. 소문자·공백 없이 견준다. */
  aliases: string[];
}

export const CSV_TEMPLATE_FIELDS: readonly CsvTemplateField[] = [
  {
    key: '회사명',
    required: true,
    aliases: [
      '회사',
      '기업',
      '기업명',
      '회사이름',
      '업체',
      '업체명',
      '기관',
      '기관명',
      'company',
      'companyname',
      'organization',
    ],
  },
  {
    key: '이름',
    aliases: ['담당자', '담당자명', '성명', '담당자이름', 'name', 'contactname', 'fullname'],
  },
  {
    key: '직함',
    aliases: ['직책', '직급', '직위', '포지션', 'title', 'position', 'jobtitle', 'role'],
  },
  {
    key: '연락 채널',
    enumName: 'SalesLeadContactChannel',
    aliases: ['연락채널', '연락수단', '채널', 'channel', 'contactchannel'],
  },
  {
    key: '연락처',
    aliases: [
      '이메일',
      '메일',
      '전화',
      '전화번호',
      '휴대폰',
      '핸드폰',
      '연락처',
      'email',
      'e-mail',
      'mail',
      'phone',
      'tel',
      'mobile',
      'contact',
      'linkedin',
    ],
  },
  {
    key: '출처',
    enumName: 'SalesLeadSource',
    aliases: ['유입', '유입경로', '경로', 'source', 'leadsource'],
  },
  {
    key: '카테고리',
    enumName: 'SalesLeadCategory',
    aliases: ['분류', '업종', '산업', 'category', 'industry'],
  },
  { key: '웹사이트', aliases: ['홈페이지', '사이트', 'url', 'website', 'homepage', 'site', 'web'] },
  { key: '사업자등록번호', aliases: ['사업자번호', '사업자', 'businessnumber', 'brn', 'taxid'] },
  {
    key: '단계',
    enumName: 'SalesLeadStage',
    aliases: ['상태', '진행상태', '진행단계', 'stage', 'status'],
  },
  {
    key: '다음 액션일',
    date: true,
    aliases: [
      '다음액션일',
      '다음연락일',
      '팔로업일',
      '예정일',
      'nextactiondate',
      'followupdate',
      'duedate',
    ],
  },
  {
    key: '다음 액션',
    aliases: ['다음액션', '다음할일', '할일', '팔로업', 'nextaction', 'followup', 'todo'],
  },
  {
    key: '메모',
    aliases: ['비고', '노트', '참고', '특이사항', 'memo', 'note', 'notes', 'comment', 'remarks'],
  },
  {
    key: '컨택일',
    date: true,
    aliases: ['연락일', '컨택날짜', '최근연락일', 'contactdate', 'lastcontact', 'contacted'],
  },
  {
    key: '컨택 기록',
    aliases: ['컨택기록', '연락기록', '연락내용', '히스토리', 'activity', 'history', 'log'],
  },
];

export const csvFieldByKey = (key: string) =>
  CSV_TEMPLATE_FIELDS.find((field) => field.key === key);

/** 선택지 칸의 선택지(enum 이름·라벨). */
export const csvFieldOptions = (field: CsvTemplateField) =>
  field.enumName ? enumOptions(field.enumName) : undefined;
