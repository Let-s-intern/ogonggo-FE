import { enumOptions, type EnumName } from '@ogonggo/api';
import type { AdminSalesOptionResponseKind } from '@ogonggo/api/src/admin';

/**
 * 백엔드 리드 CSV 가져오기(LC-3686)가 받는 양식의 열. 열 이름이 그대로 CSV 헤더다. 회사명만 필수이고, 양식에 없는 열이 있으면
 * 서버가 거절한다. 날짜는 `YYYY-MM-DD`·`YYYY.MM.DD`·`YYYY/MM/DD`.
 *
 * 선택지 칸은 두 가지다(LC-3705).
 * - 구분은 enum 이다. 서버가 화면 라벨과 enum 이름을 모두 받는다. 비우면 리드다.
 * - 첫 연락 수단·추가 연락수단·카테고리·단계는 운영자가 바꾸는 세일즈 옵션이다. 서버가 옵션 이름만 받는다(예전 enum
 *   이름은 행 오류). 선택지는 옵션 목록에서 오므로 여기서는 옵션 종류만 적고, 화면(`pages/sales-lead-list`)이 옵션 훅으로
 *   선택지를 만든다. 단계를 비우면 시작 전이다.
 * - 카테고리는 enum 이던 때(LC-3706 전)의 이름(`EDUCATION_PLATFORM`·`ETC`)도 서버가 받는다. 화면도 `legacyValues` 로 같은
 *   이름의 옵션에 짝짓는다.
 *
 * `추가 연락수단`·`추가 연락처` 두 열이 추가 연락수단 한 줄이다(LC-3706). 한 행에 한 줄만 받는다. 종류가 비고 값만 있으면
 * 서버가 `기타` 로 넣고, 종류만 있고 값이 없으면 버린다.
 *
 * 이름을 바꾼 열은 예전 이름도 별칭으로 같은 칸에 짝짓는다(LC-3706). `출처` → `첫 연락 수단`, `연락 채널` → `추가 연락수단`,
 * `연락처` → `추가 연락처`. 서버도 예전 이름을 같은 열로 받는다.
 *
 * 순서는 백엔드 `SalesLeadCsvParser.COLUMNS` 그대로다. 정적 양식 파일(`public/sales-lead-template.csv`)과 같다.
 */
export interface CsvTemplateField {
  key: string;
  required?: boolean;
  /** enum 선택지 칸이면 그 enum. */
  enumName?: EnumName;
  /** 세일즈 옵션 선택지 칸이면 그 옵션 종류. */
  optionKind?: CsvOptionKind;
  date?: boolean;
  /** 헤더 자동 매칭에 쓰는 다른 이름. 소문자·공백 없이 견준다. */
  aliases: string[];
  /** 예전 값 → 지금 선택지 이름. 옵션 칸에서 예전 enum 이름을 그 이름의 옵션으로 짝짓는다(대소문자 무시). */
  legacyValues?: Record<string, string>;
}

/** CSV 에 쓰는 세일즈 옵션 종류. 메모 채널은 양식에 없다. */
export type CsvOptionKind = Extract<
  AdminSalesOptionResponseKind,
  'STAGE' | 'SOURCE' | 'CONTACT_CHANNEL' | 'CATEGORY'
>;

/** 선택지 칸의 선택지 하나. `value` 가 값 매핑에 남는 값이다(enum 이름이나 옵션 이름). */
export interface CsvChoice {
  value: string;
  label: string;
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
    key: '추가 연락수단',
    optionKind: 'CONTACT_CHANNEL',
    aliases: ['연락 채널', '연락채널', '연락수단', '연락방법', 'contactchannel', 'channel'],
  },
  {
    key: '추가 연락처',
    aliases: ['연락처', '연락처주소', 'contact', 'linkedin', '링크드인'],
  },
  {
    key: '이메일',
    aliases: ['메일', '이메일주소', '메일주소', 'email', 'e-mail', 'mail'],
  },
  {
    key: '전화',
    aliases: ['전화번호', '휴대폰', '휴대폰번호', '핸드폰', '연락처번호', 'phone', 'tel', 'mobile'],
  },
  {
    key: '첫 연락 수단',
    optionKind: 'SOURCE',
    aliases: ['출처', '유입', '유입경로', '경로', 'source', 'leadsource'],
  },
  {
    key: '카테고리',
    optionKind: 'CATEGORY',
    // 서버 `SalesLeadCsvParser.LEGACY_CATEGORY_NAMES` 와 같다.
    legacyValues: { EDUCATION_PLATFORM: '교육 플랫폼', ETC: '기타' },
    aliases: ['분류', '업종', '산업', 'category', 'industry'],
  },
  { key: '웹사이트', aliases: ['홈페이지', '사이트', 'url', 'website', 'homepage', 'site', 'web'] },
  { key: '사업자등록번호', aliases: ['사업자번호', '사업자', 'businessnumber', 'brn', 'taxid'] },
  {
    key: '구분',
    enumName: 'SalesLeadKind',
    aliases: ['고객구분', '리드구분', '유형', 'kind', 'type'],
  },
  {
    key: '단계',
    optionKind: 'STAGE',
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

/** 선택지 칸인가(enum 이나 세일즈 옵션). */
export const isChoiceField = (field: CsvTemplateField) =>
  Boolean(field.enumName || field.optionKind);

/** enum 선택지 칸의 선택지(enum 이름·라벨). 옵션 칸은 옵션 목록을 받는 화면이 만든다. */
export const csvEnumChoices = (field: CsvTemplateField): CsvChoice[] | undefined =>
  field.enumName
    ? enumOptions(field.enumName).map((option) => ({
        value: option.value as string,
        label: option.label,
      }))
    : undefined;
