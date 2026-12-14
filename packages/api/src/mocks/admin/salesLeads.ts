import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminSalesLeadContactRequest,
  AdminSalesLeadContactResponse,
  AdminSalesLeadContractResponse,
  AdminSalesLeadDetailResponse,
  AdminSalesLeadFilterCountResponse,
  AdminSalesLeadKindRequest,
  AdminSalesLeadManagerResponse,
  AdminSalesLeadMemberCandidateResponse,
  AdminSalesLeadMemberResponse,
  AdminSalesLeadStageCountResponse,
  AdminSalesLeadStageRequest,
  AdminSalesLeadSummaryResponse,
  CreateAdminSalesLeadRequest,
  ReplaceAdminSalesLeadRequest,
} from '../../generated/admin/models';
import { COMPANY_MEMBER_FIXTURES, USER_MEMBER_FIXTURES } from '../fixtures/admin-member';
import { generalMemberName } from './members';
import { matches, ok, paginate, readPaging } from './paging';
// 순환 참조지만 요청을 받을 때에야 부르므로 모듈을 읽는 순서와 상관없다.
import { customFieldsOf } from './salesTable';
import {
  fixedFirstStage,
  liveOptionsOf,
  optionRef,
  optionUnavailable,
  seedOptionId,
  selectableOption,
  type SalesOption,
  type SalesOptionKind,
} from './salesOptions';
import {
  appendNote,
  appendStageChange,
  clearNotes,
  kstDay,
  lastContactedDateOf,
  nextScheduledNoteOf,
  noteChannelUsageCount,
  notesOf,
} from './salesTimeline';

/**
 * 리드·고객사(`/api/v1/admin/sales-leads`, 백엔드 LC-3686, 리드·고객사 통합 LC-3705). 한 행이 담당자 한 명이고 구분(`kind`)으로
 * 리드와 고객사를 나눈다.
 *
 * 경로·요청·응답은 `ogonggo-api-admin` 의 `/v3/api-docs` 그대로다. 서버 규칙 중 화면이 보는 것만 흉내 낸다.
 * - 목록은 등록 역순(id 역순). `kind`·`stageOptionId`·`keyword`·`managerUserId`·`memberStatus`·`joined`·`hasActiveDeal` 로
 *   거른다. `keyword` 는 회사명·이름·이메일·추가 연락수단 값을 보고, 숫자·하이픈·공백·`+` 뿐이면 전화번호도 숫자끼리 견준다.
 * - 필터 칩 수는 칩 자체의 조건(`memberStatus`·`joined`·`hasActiveDeal`)을, 단계 탭 수는 `stageOptionId` 를 빼고 센다.
 *   단계 탭은 지우지 않은 단계 옵션 전부를 옵션 순서대로 담고 행이 없으면 0 이다.
 * - 단계·첫 연락 수단·카테고리는 세일즈 옵션 id 로 받고 `{ id, name }` 으로 준다(`salesOptions.ts`). 고를 수 없는 옵션이면
 *   400. 카테고리는 목록·필터 칩·단계 탭에서 `categoryOptionId` 로도 거른다.
 * - 추가 연락수단(LC-3706)은 행마다 순서 있는 줄 목록이다(최대 20줄, 값 1~255자, 종류는 추가 연락수단 옵션). 수정(PUT)은
 *   보내면 통째로 바꾸고(빈 배열이면 모두 지움), 보내지 않거나 null 이면 그대로 둔다. 줄의 종류 옵션이 없으면 이름이
 *   `알 수 없는 추가 연락수단` 이다. 시드는 예전 `연락처` 값이 있던 행을 배포 전 SQL 처럼 첫 줄로 옮긴 모양이다.
 * - 단계는 `PATCH .../stage` 로만 바꾼다. 바꾸면 오늘 날짜의 상태변경 메모가 그때 단계 이름 글자로 남는다.
 * - 구분은 추가 때 받고, 그 뒤로는 `PATCH .../kind` 로만 바꾼다. 바뀌면 오늘 날짜의 기록 메모(`고객사로 바꿈`·`리드로 되돌림`)가
 *   남는다. 수정(PUT)은 단계와 구분을 받지 않는다.
 * - 삭제는 소프트 삭제다(한 건 `DELETE`, 여러 건 `POST .../deletions`). 지운 행은 어디에도 보이지 않지만 메모는 남아 메모 채널 쓰는 수에 들어간다(서버와 같다).
 * - 광고 계약은 서버가 연결 회원이 신청한 것으로 찾지만 목은 행마다 값으로 두고 회원을 연결한 행에만 보인다. 경로(`source`)는
 *   유료 광고 신청과 비즈니스 공고 등록이다. 진행 중 딜은 유료 광고 신청 중 신청·협의 중, 누적 거래액은 유료 광고 신청 중 승인
 *   계약 결제 금액 합이다.
 * - 오공고 가입은 연결한 회원이 있거나, 법인 표기·공백을 뺀 회사명이 같은 기업 회원(탈퇴 제외)이 있는 경우다.
 * - 회원 후보는 기업 회원 픽스처와 이메일·이름+회사·이메일 도메인으로 견준다. 사업자번호만 같으면 회사 후보다.
 *   서버처럼 탈퇴 회원은 빼고, `후보 아님` 으로 고른 회원도 뺀다.
 * - CSV 가져오기의 중복 처리(`duplicatePolicy`, LC-3707)는 쿼리로 받는다(서버는 multipart 칸으로도 받아 목도 둘 다 본다).
 *   같은 사람은 이메일이 같거나 회사명·이름이 같은 행이다(서버 `SalesLeadPersonIndex`).
 * - CSV 는 서버 양식대로 읽는다. 단계·첫 연락 수단 열은 옵션 이름으로 찾고, 한 행이라도 틀리면 아무것도 넣지 않고 400 이다.
 *   `추가 연락수단`·`추가 연락처` 열이 한 줄이다(종류가 비고 값만 있으면 `기타`, 종류만 있으면 버림). 예전 이름 `출처`·
 *   `연락 채널`·`연락처` 열은 새 이름 열로 받는다(LC-3706).
 *   목은 UTF-8 만 읽는다.
 *
 * 메모리에만 두어 새로고침하면 처음으로 돌아간다.
 */

type Kind = AdminSalesLeadSummaryResponse['kind'];

interface Row {
  id: number;
  kind: Kind;
  companyName: string;
  name?: string;
  title?: string;
  /** 추가 연락수단 줄. 적은 순서다. */
  contacts: { channelOptionId: number; value: string }[];
  email?: string;
  phone?: string;
  sourceOptionId?: number;
  categoryOptionId?: number;
  websiteUrl?: string;
  businessNumber?: string;
  stageOptionId: number;
  managerUserId?: number;
  memo?: string;
  registeredAt: string;
  updatedAt: string;
  deleted: boolean;
}

/** 추가·수정 요청에서 오는 칸. 구분·단계는 따로 받는다. 추가 연락수단이 없으면(수정에서 보내지 않음) 그대로 둔다. */
type RowFields = Omit<
  Row,
  'id' | 'kind' | 'stageOptionId' | 'registeredAt' | 'updatedAt' | 'deleted' | 'contacts'
> & { contacts?: Row['contacts'] };

interface Store {
  rows: Row[];
  /** 행별 광고 계약(상태·경로 무관). 회원을 연결한 행에만 보인다. */
  contracts: Map<number, ContractSeed[]>;
  /** 행별 연결 회원 하나. */
  links: Map<number, number>;
  /** 행별 `후보 아님` 으로 고른 회원. */
  dismissed: Map<number, Set<number>>;
  nextId: number;
}

const at = (offset: number) => `${kstDay(offset)}T10:00:00`;
const kstNow = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);

/** 담당자로 쓰는 관리자 회원. 회원 목 첫 번째 회원이 관리자 역할이다. */
const MANAGER_ID = 1;

/**
 * 기업 회원 픽스처와 겹치게 둔 행들. 첫 회원은 고객사 1 에 연결해 `연결` 을, 둘째 회원과 같은 이메일의 리드로 `후보` 를,
 * 셋째 회원과 사업자번호만 같은 리드로 `회사 후보` 를 목에서도 본다. 계약이 보이게 넷째·다섯째 회원도 고객사 3·9 에
 * 연결해 둔다(`seed`).
 */
const LINKED_MEMBER = COMPANY_MEMBER_FIXTURES[0];
const CANDIDATE_MEMBER = COMPANY_MEMBER_FIXTURES[1];
const COMPANY_CANDIDATE_MEMBER = COMPANY_MEMBER_FIXTURES[2];

const stage = (name: string) => seedOptionId('STAGE', name);
const source = (name: string) => seedOptionId('SOURCE', name);
const category = (name: string) => seedOptionId('CATEGORY', name);
const contactChannel = (name: string) => seedOptionId('CONTACT_CHANNEL', name);
const noteChannels = (...names: string[]) =>
  names.map((name) => seedOptionId('NOTE_CHANNEL', name));

type RowSeed = Omit<Row, 'registeredAt' | 'updatedAt' | 'deleted' | 'contacts'> & {
  /** 추가 연락수단 줄. `[종류 이름, 값]`. */
  contacts?: [string, string][];
  /** 등록일. 오늘 기준 며칠 전인지. */
  offset: number;
  /** 마지막 수정일. 비우면 등록일이다. */
  updatedOffset?: number;
};

function seedRows(): Row[] {
  const rows: RowSeed[] = [
    {
      id: 1,
      kind: 'CUSTOMER',
      companyName: LINKED_MEMBER?.companyName ?? '셀리맥스',
      name: '한지우',
      title: '인사 담당',
      email: 'jiwoo@sellymax.com',
      phone: '010-2345-6789',
      sourceOptionId: source('콜드 메일'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('완료'),
      managerUserId: MANAGER_ID,
      memo: '계약서는 매년 1월에 갱신. 세금계산서는 회계팀 별도 메일로 발송.',
      offset: -95,
      updatedOffset: -1,
    },
    {
      id: 2,
      kind: 'LEAD',
      companyName: '비나우',
      name: '송지안',
      title: '마케팅 리드',
      contacts: [['링크드인', 'https://www.linkedin.com/in/jian-song']],
      sourceOptionId: source('링크드인 DM'),
      stageOptionId: stage('보류'),
      memo: '올해 예산 소진. 내년 상반기 다시 연락.',
      offset: -50,
      updatedOffset: -10,
    },
    {
      id: 3,
      kind: 'CUSTOMER',
      companyName: '클래스101',
      name: '김하늘',
      title: '매니저',
      contacts: [
        ['링크드인', 'www.linkedin.com/in/hanul-kim'],
        ['기타', '카카오톡 hanul101'],
      ],
      email: 'hanul@class101.net',
      phone: '02-555-0101',
      sourceOptionId: source('링크드인 DM'),
      categoryOptionId: category('교육 플랫폼'),
      websiteUrl: 'https://class101.net',
      stageOptionId: stage('미팅·제안'),
      managerUserId: MANAGER_ID,
      memo: '결정권자는 팀장 박서준. 연말 예산 마감 12월 중순이라 이번 달 안에 제안서 확정 필요.',
      offset: -45,
      updatedOffset: -1,
    },
    {
      id: 4,
      kind: 'CUSTOMER',
      companyName: '와디즈',
      name: '이도윤',
      title: '채용 담당',
      email: 'doyoon@wadiz.com',
      sourceOptionId: source('콜드 메일'),
      categoryOptionId: category('기타'),
      stageOptionId: stage('컨택'),
      offset: -40,
      updatedOffset: -6,
    },
    {
      id: 5,
      kind: 'LEAD',
      companyName: '에코마케팅',
      name: '정민아',
      title: '팀장',
      phone: '010-1234-0000',
      sourceOptionId: source('콜드콜'),
      stageOptionId: stage('컨택'),
      offset: -38,
      updatedOffset: -6,
    },
    {
      id: 6,
      kind: 'LEAD',
      companyName: CANDIDATE_MEMBER?.companyName ?? '하이퍼앰',
      name: CANDIDATE_MEMBER?.managerName ?? '배수민',
      title: '팀장',
      email: CANDIDATE_MEMBER?.managerEmail ?? 'sumin.bae@hyperm.example',
      sourceOptionId: source('콜드 메일'),
      stageOptionId: stage('미팅·제안'),
      managerUserId: MANAGER_ID,
      offset: -35,
      updatedOffset: -4,
    },
    // 같은 회사를 다르게 적은 두 행. 법인 표기·공백이 달라도 같은 회사 사람으로 묶이는지 본다.
    {
      id: 7,
      kind: 'CUSTOMER',
      companyName: '(주)롯데컬처웍스',
      name: '박서연',
      title: '광고 담당',
      email: 'seoyeon@lottecultureworks.example',
      sourceOptionId: source('콜드 메일'),
      stageOptionId: stage('컨택'),
      offset: -33,
    },
    {
      id: 8,
      kind: 'CUSTOMER',
      companyName: '롯데 컬처웍스',
      name: '최민재',
      sourceOptionId: source('기타'),
      stageOptionId: stage('컨택'),
      offset: -32,
    },
    {
      id: 9,
      kind: 'CUSTOMER',
      companyName: '에듀월드',
      name: '문서윤',
      title: 'HR 매니저',
      email: 'seoyun@eduworld.example',
      phone: '010-5555-1212',
      sourceOptionId: source('리서치'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('완료'),
      managerUserId: MANAGER_ID,
      offset: -30,
      updatedOffset: -5,
    },
    // CSV 로 회사만 넣은 행처럼 이름·연락처가 없다.
    {
      id: 10,
      kind: 'LEAD',
      companyName: '하이퍼앰',
      sourceOptionId: source('리서치'),
      stageOptionId: stage('시작 전'),
      offset: -28,
    },
    {
      id: 11,
      kind: 'LEAD',
      companyName: '코드브릿지',
      name: '백승호',
      title: '대표',
      phone: '010-3030-4040',
      sourceOptionId: source('콜드콜'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('응답'),
      offset: -25,
      updatedOffset: -9,
    },
    {
      id: 12,
      kind: 'LEAD',
      companyName: '스텝업아카데미',
      name: '유채원',
      title: '교육 운영',
      email: 'chaewon@stepup-academy.example',
      businessNumber: COMPANY_CANDIDATE_MEMBER?.businessRegistrationNumber ?? '370-37-03700',
      sourceOptionId: source('리서치'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('컨택'),
      offset: -22,
    },
    {
      id: 13,
      kind: 'CUSTOMER',
      companyName: '한빛러닝랩',
      name: '장우진',
      title: '교육사업팀장',
      email: 'woojin@hanbit-learning.example',
      phone: '031-700-1234',
      sourceOptionId: source('기타'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('완료'),
      offset: -20,
      updatedOffset: -15,
    },
    {
      id: 14,
      kind: 'LEAD',
      companyName: '모먼트커머스',
      name: '서지호',
      title: '그로스 매니저',
      contacts: [['링크드인', 'https://www.linkedin.com/in/jiho-seo']],
      sourceOptionId: source('링크드인 DM'),
      categoryOptionId: category('기타'),
      stageOptionId: stage('컨택 실패'),
      offset: -18,
      updatedOffset: -12,
    },
    {
      id: 15,
      kind: 'LEAD',
      companyName: '온새미로',
      name: '이수빈',
      title: '인사팀',
      email: 'subin@onsaemiro.example',
      sourceOptionId: source('콜드 메일'),
      stageOptionId: stage('시작 전'),
      offset: -15,
    },
    {
      id: 16,
      kind: 'CUSTOMER',
      companyName: '클래스101',
      name: '박서준',
      title: '팀장',
      email: 'seojun@class101.net',
      sourceOptionId: source('링크드인 DM'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('미팅·제안'),
      managerUserId: MANAGER_ID,
      offset: -14,
    },
    {
      id: 17,
      kind: 'LEAD',
      companyName: '데이터온',
      name: '권민혁',
      title: 'CTO',
      email: 'minhyuk@dataon.example',
      sourceOptionId: source('콜드 메일'),
      categoryOptionId: category('기타'),
      stageOptionId: stage('응답'),
      offset: -12,
      updatedOffset: -4,
    },
    {
      id: 18,
      kind: 'LEAD',
      companyName: '위드런',
      name: '조하은',
      title: '채용 담당',
      phone: '010-7777-8888',
      sourceOptionId: source('콜드콜'),
      stageOptionId: stage('컨택'),
      offset: -10,
    },
    {
      id: 19,
      kind: 'LEAD',
      companyName: '브릿지랩',
      name: '남궁연',
      title: '매니저',
      contacts: [['기타', '카카오톡 오픈채팅']],
      sourceOptionId: source('기타'),
      stageOptionId: stage('시작 전'),
      offset: -8,
    },
    {
      id: 20,
      kind: 'CUSTOMER',
      companyName: '비나우',
      name: '윤태오',
      sourceOptionId: source('기타'),
      stageOptionId: stage('컨택'),
      memo: '지인 소개로 받은 연락처. 아직 연락 전.',
      offset: -6,
    },
    {
      id: 21,
      kind: 'LEAD',
      companyName: '넥스트스텝',
      name: '오다인',
      title: '커리어팀',
      email: 'dain@nextstep.example',
      sourceOptionId: source('리서치'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('보류'),
      offset: -5,
    },
    {
      id: 22,
      kind: 'LEAD',
      companyName: '러닝메이트',
      name: '허준',
      title: '대표',
      phone: '010-2222-3333',
      sourceOptionId: source('콜드콜'),
      stageOptionId: stage('시작 전'),
      offset: -3,
    },
    {
      id: 23,
      kind: 'LEAD',
      companyName: '픽셀웍스',
      name: '표유나',
      title: '디자인 리드',
      contacts: [['링크드인', 'https://www.linkedin.com/in/yuna-pyo']],
      sourceOptionId: source('링크드인 DM'),
      stageOptionId: stage('응답'),
      managerUserId: MANAGER_ID,
      offset: -2,
      updatedOffset: -1,
    },
    {
      id: 24,
      kind: 'CUSTOMER',
      companyName: '그로우스쿨',
      name: '신다은',
      title: '사업개발',
      email: 'daeun@growschool.example',
      phone: '010-4545-6767',
      sourceOptionId: source('콜드 메일'),
      categoryOptionId: category('교육 플랫폼'),
      stageOptionId: stage('완료'),
      managerUserId: MANAGER_ID,
      offset: -1,
    },
    {
      id: 25,
      kind: 'LEAD',
      companyName: '썸원랩',
      name: '김태린',
      stageOptionId: stage('시작 전'),
      offset: 0,
    },
    // 필수 칸만 있는 행. 짝수 id 라 없는 칸이 모두 `null` 로 나간다(`toListSummary`·`toDetail`). 서버가 빈 옵션을
    // `null` 로 줄 때 수정 폼·더블클릭 수정이 깨졌다(2026-12-07). 합성 데이터.
    {
      id: 26,
      kind: 'CUSTOMER',
      companyName: '합성빈고객사',
      stageOptionId: stage('완료'),
      offset: 0,
    },
    { id: 28, kind: 'LEAD', companyName: '합성빈리드', stageOptionId: stage('시작 전'), offset: 0 },
  ];
  return rows.map(({ offset, updatedOffset, contacts, ...row }) => ({
    ...row,
    contacts: (contacts ?? []).map(([channel, value]) => ({
      channelOptionId: contactChannel(channel),
      value,
    })),
    registeredAt: at(offset),
    updatedAt: at(updatedOffset ?? offset),
    deleted: false,
  }));
}

/** 시드 계약. 게시 기간과 상품 수는 상품(`PRODUCT_SEEDS`)에서 읽을 때 셈한다. */
interface ContractSeed {
  contractId: number;
  recruitmentTitle: string;
  status: AdminSalesLeadContractResponse['status'];
  source: AdminSalesLeadContractResponse['source'];
  budgetAmount?: number;
  paymentAmount?: number;
  registeredAt: string;
}

/**
 * 행별 시드 계약. 서버는 계약을 연결 회원으로 붙이지만 목은 행마다 두고, 회원을 연결한 행에만 보인다(`contractsOf`).
 * 6·13·24 는 회원을 연결하지 않아 계약이 0건으로 보이고, 목에서 회원을 연결하면 나타난다.
 */
function seedContracts(): Map<number, ContractSeed[]> {
  const contract = (
    contractId: number,
    recruitmentTitle: string,
    status: ContractSeed['status'],
    source: ContractSeed['source'],
    offset: number,
    budgetAmount?: number,
    paymentAmount?: number,
  ): ContractSeed => ({
    contractId,
    recruitmentTitle,
    status,
    source,
    budgetAmount,
    paymentAmount,
    registeredAt: at(offset),
  });
  const PAID = 'APPLICATION_FORM';
  const POSTING = 'COMPANY_POSTING';
  const ADMIN = 'ADMIN';
  return new Map([
    [
      1,
      [
        // 세일즈가 딜에서 만든 어드민 등록 계약(LC-3730). 유료 광고 칸에 든다.
        contract(48, '공고 상세 배너 11월', 'APPROVED', ADMIN, -35, undefined, 400_000),
        contract(46, '브랜드 디자이너 신입', 'REQUESTED', POSTING, -2),
        contract(31, '2027 상반기 신입 마케터 채용', 'NEGOTIATING', PAID, -3, 1_500_000),
        contract(28, '데이터 분석가 인턴 모집', 'REQUESTED', PAID, -9),
        contract(45, '마케팅 인턴', 'APPROVED', POSTING, -12),
        contract(44, '세일즈 매니저 경력직', 'REJECTED', PAID, -20, 500_000),
        contract(22, '2026 하반기 마케터 채용', 'APPROVED', PAID, -60, 3_000_000, 2_700_000),
        // 승인됐지만 결제 금액과 기간을 아직 적지 않은 계약.
        contract(20, '2026 상반기 영업 신입 채용', 'APPROVED', PAID, -90, 1_500_000),
      ],
    ],
    [
      3,
      [
        contract(33, '콘텐츠 에디터 신입', 'REQUESTED', PAID, -1, 800_000),
        contract(37, '콘텐츠 에디터 인턴', 'REJECTED', PAID, -14, 600_000),
        contract(47, '영상 편집자 인턴', 'REJECTED', POSTING, -16),
        contract(24, '디자이너 인턴', 'APPROVED', PAID, -40, 1_000_000, 900_000),
        contract(25, '디자이너 신입', 'APPROVED', PAID, -42, 700_000, 600_000),
      ],
    ],
    [6, [contract(41, '그로스 해커 경력직', 'NEGOTIATING', PAID, -3, 2_000_000)]],
    [
      9,
      [
        contract(35, '교육 콘텐츠 기획자 채용', 'NEGOTIATING', PAID, -5, 1_200_000),
        contract(26, '운영 매니저 경력직', 'APPROVED', PAID, -50, 2_000_000, 2_000_000),
      ],
    ],
    [
      13,
      [
        contract(30, '강사 매니저 신입', 'REJECTED', PAID, -30, 500_000),
        contract(29, '교육사업 인턴 모집', 'APPROVED', PAID, -70, 1_000_000, 900_000),
      ],
    ],
    [24, [contract(43, '프로덕트 디자이너 채용', 'REQUESTED', POSTING, -1)]],
  ]);
}

interface ProductSeed {
  productName: string;
  /** 게시 기간. 오늘 기준 며칠 뒤(음수는 앞)인지. 비우면 기간을 아직 정하지 않은 상품이다. */
  period?: [start: number, end: number];
}

/** 계약 id 별 상품. 반려 계약(37)도 하나 두어 캘린더에서 빠지는지 본다. 없는 계약은 상품 0개다. */
const PRODUCT_SEEDS: Record<number, ProductSeed[]> = {
  31: [
    { productName: '메인 배너', period: [7, 37] },
    { productName: '추천 공고', period: [7, 21] },
  ],
  22: [
    { productName: '메인 배너', period: [-55, -25] },
    { productName: '추천 공고', period: [-55, -41] },
  ],
  33: [{ productName: '추천 공고', period: [3, 17] }],
  37: [{ productName: '추천 공고', period: [0, 14] }],
  24: [{ productName: '추천 공고', period: [-35, -5] }],
  41: [{ productName: '메인 배너' }],
  35: [{ productName: '뉴스레터', period: [10, 24] }],
  26: [
    { productName: '메인 배너', period: [-45, -15] },
    { productName: '뉴스레터', period: [-10, 20] },
  ],
  29: [{ productName: '추천 공고', period: [-65, -35] }],
};

export interface ContractProduct {
  contractProductId: number;
  productName: string;
  startDate?: string;
  endDate?: string;
}

/** 계약의 상품. 상품 id 는 시드 순서대로 101 부터다. 오늘 기준 날짜라 부를 때마다 만든다. 보드 목도 읽는다. */
export function productsOf(contractId: number): ContractProduct[] {
  let nextId = 101;
  for (const [id, seeds] of Object.entries(PRODUCT_SEEDS)) {
    if (Number(id) === contractId) {
      return seeds.map((seed, index) => ({
        contractProductId: nextId + index,
        productName: seed.productName,
        startDate: seed.period ? kstDay(seed.period[0]) : undefined,
        endDate: seed.period ? kstDay(seed.period[1]) : undefined,
      }));
    }
    nextId += seeds.length;
  }
  return [];
}

/**
 * 없는 값. 서버는 `null` 로 주지만 생성 타입은 `undefined` 만 적는다. 화면이 둘 다 견디는지 보려고 짝수 id 계약은 `null`,
 * 홀수 id 계약은 빈 칸(`undefined`)으로 준다. 실제 서버 응답에는 `undefined` 가 없다(합성 데이터).
 */
const absentFor = (id: number) => (id % 2 === 0 ? (null as never) : undefined);

/** 계약 응답. 게시 기간은 상품 기간 중 가장 이른 시작일·가장 늦은 종료일이다(서버와 같다). */
function contractResponseOf(seed: ContractSeed): AdminSalesLeadContractResponse {
  const products = productsOf(seed.contractId);
  const starts = products.flatMap((product) => product.startDate ?? []).sort();
  const ends = products.flatMap((product) => product.endDate ?? []).sort();
  return {
    ...seed,
    // 계약 이름은 시드에 따로 두지 않고 공고명과 같게 둔다(기존 계약은 공고명으로 채웠다, LC-3740).
    contractName: seed.recruitmentTitle,
    budgetAmount: seed.budgetAmount ?? absentFor(seed.contractId),
    paymentAmount: seed.paymentAmount ?? absentFor(seed.contractId),
    startDate: starts[0] ?? absentFor(seed.contractId),
    endDate: ends.at(-1) ?? absentFor(seed.contractId),
    productCount: products.length,
  };
}

/** 타임라인 메모는 공용 저장소에 둔다. 행 id 는 시드에 적은 값이다. */
function seedNotes(): void {
  clearNotes();
  const note = (
    salesLeadId: number,
    type: 'RECORD' | 'SCHEDULED' | 'STAGE_CHANGE',
    offset: number,
    content: string | undefined,
    extra: { channels?: string[]; from?: string; to?: string } = {},
  ) =>
    appendNote(salesLeadId, {
      type,
      date: kstDay(offset),
      channelOptionIds: noteChannels(...(extra.channels ?? [])),
      content,
      fromStage: extra.from,
      toStage: extra.to,
    });
  note(1, 'STAGE_CHANGE', -30, '계약 체결', { from: '미팅·제안', to: '완료' });
  note(1, 'RECORD', -3, '상반기 채용 광고 견적 회신', { channels: ['이메일'] });
  note(1, 'SCHEDULED', 5, '견적 확정 전화', { channels: ['통화'] });
  note(2, 'RECORD', -10, '예산 소진으로 보류 회신', { channels: ['이메일'] });
  note(2, 'SCHEDULED', 120, '2027 상반기 재컨택');
  note(3, 'RECORD', -6, '콜드 DM 발송 (부트캠프 홍보상품)', { channels: ['문자·메신저'] });
  note(3, 'RECORD', -3, '소개서 받아보고 싶다고 회신', { channels: ['이메일'] });
  note(3, 'STAGE_CHANGE', -3, undefined, { from: '컨택', to: '응답' });
  note(3, 'RECORD', -2, '통화로 소개서 요청 받아 메일 발송. 다음주 수요일 미팅 합의.', {
    channels: ['통화', '이메일'],
  });
  note(3, 'RECORD', -1, '고객사로 바꿈');
  note(3, 'STAGE_CHANGE', -1, undefined, { from: '응답', to: '미팅·제안' });
  note(3, 'SCHEDULED', 6, '미팅', { channels: ['비대면 미팅'] });
  note(4, 'RECORD', -6, '채용공고 홍보 제안 메일 발송', { channels: ['이메일'] });
  note(4, 'SCHEDULED', 2, '팔로업 메일', { channels: ['이메일'] });
  note(5, 'RECORD', -6, '콜드콜. 부재중, 재통화 예정', { channels: ['통화'] });
  note(5, 'SCHEDULED', 0, '재통화', { channels: ['통화'] });
  note(6, 'RECORD', -8, '미팅 진행', { channels: ['대면 미팅'] });
  note(6, 'RECORD', -4, '제안서 발송', { channels: ['이메일'] });
  note(6, 'SCHEDULED', 4, '제안서 회신', { channels: ['이메일'] });
  note(9, 'RECORD', -5, '견적서 전달', { channels: ['문자·메신저'] });
  note(10, 'SCHEDULED', 3, '담당자 찾기');
  note(14, 'RECORD', -12, '링크드인 DM 세 번 보냈지만 답이 없음', { channels: ['기타'] });
  note(14, 'STAGE_CHANGE', -12, undefined, { from: '컨택', to: '컨택 실패' });
  note(17, 'RECORD', -4, '데모 요청 회신', { channels: ['이메일'] });
  note(17, 'SCHEDULED', 1, '데모 일정 잡기', { channels: ['비대면 미팅'] });
  // 캘린더 월간은 한 칸에 4건까지만 보이고 나머지를 `+N건` 으로 접는다. 주간이 접지 않고 다 보이는지 보려고 같은 날에 더 둔다.
  note(4, 'SCHEDULED', 1, '견적 메일 회신 확인', { channels: ['이메일'] });
  note(6, 'SCHEDULED', 1, '제안서 검토 결과 듣기. 예산 범위와 게시 기간을 함께 정하기로 함', {
    channels: ['통화'],
  });
  note(9, 'SCHEDULED', 1, '계약서 초안 보내기', { channels: ['이메일'] });
  note(10, 'SCHEDULED', 1, '채용 담당자 연락처 받기');
  note(23, 'RECORD', -1, '포트폴리오 공고 홍보에 관심 있다고 답장', { channels: ['문자·메신저'] });
}

function seed(): Store {
  seedNotes();
  const rows = seedRows();
  return {
    rows,
    contracts: seedContracts(),
    links: new Map<number, number>(
      (
        [
          [1, LINKED_MEMBER],
          [3, COMPANY_MEMBER_FIXTURES[3]],
          [9, COMPANY_MEMBER_FIXTURES[4]],
        ] as const
      ).flatMap(([rowId, member]) => (member ? [[rowId, member.id] as [number, number]] : [])),
    ),
    dismissed: new Map(),
    nextId: Math.max(...rows.map((row) => row.id)) + 1,
  };
}

let store: Store = seed();

const liveRows = () => store.rows.filter((row) => !row.deleted);
const findRow = (raw: unknown) => liveRows().find((row) => row.id === Number(raw));

const memberOf = (userId: number): AdminSalesLeadMemberResponse | undefined => {
  const member = COMPANY_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
  return member
    ? {
        userId: member.id,
        email: member.managerEmail,
        status: member.status,
        organizationName: member.companyName,
        managerName: member.managerName,
      }
    : undefined;
};

export const managerOf = (
  userId: number | undefined,
): AdminSalesLeadManagerResponse | undefined => {
  const user = USER_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
  return user ? { userId: user.id, name: generalMemberName(user.id) ?? user.nickname } : undefined;
};

/**
 * 같은 회사 도메인으로 보지 않는 메일. `example.com` 은 서버 목록에 없지만 기업 회원 픽스처가 모두 이 도메인이라, 빼지 않으면
 * 그 도메인 행 하나에 회원 전부가 후보로 붙는다.
 */
const FREE_MAIL_DOMAINS = new Set([
  'gmail.com',
  'naver.com',
  'daum.net',
  'hanmail.net',
  'kakao.com',
  'example.com',
]);
const domainOf = (email: string | undefined) => email?.split('@')[1]?.toLowerCase();
const digits = (value: string | undefined) => value?.replace(/\D/g, '') ?? '';
const normalizeName = (value: string | undefined) => value?.replace(/\s/g, '') ?? '';
const normalizeCompany = (value: string | undefined) =>
  normalizeName(value).replace(/\(주\)|주식회사|㈜/g, '');

function candidatesOf(row: Row) {
  const dismissed = store.dismissed.get(row.id) ?? new Set<number>();
  const person: AdminSalesLeadMemberCandidateResponse[] = [];
  const company: AdminSalesLeadMemberCandidateResponse[] = [];
  for (const fixture of COMPANY_MEMBER_FIXTURES) {
    if (fixture.status === 'WITHDRAWN' || dismissed.has(fixture.id)) continue;
    const member = memberOf(fixture.id);
    if (!member) continue;
    const reasons: AdminSalesLeadMemberCandidateResponse['reasons'] = [];
    const email = row.email?.toLowerCase();
    if (email && email === fixture.managerEmail.toLowerCase()) reasons.push('EMAIL');
    if (
      row.name &&
      normalizeName(row.name) === normalizeName(fixture.managerName) &&
      normalizeCompany(row.companyName) === normalizeCompany(fixture.companyName)
    ) {
      reasons.push('NAME_AND_COMPANY');
    }
    const domain = domainOf(row.email);
    if (
      domain &&
      !FREE_MAIL_DOMAINS.has(domain) &&
      domain === domainOf(fixture.managerEmail) &&
      !reasons.includes('EMAIL')
    ) {
      reasons.push('EMAIL_DOMAIN');
    }
    if (reasons.length > 0) {
      person.push({ member, reasons });
      continue;
    }
    if (
      row.businessNumber &&
      digits(row.businessNumber) === digits(fixture.businessRegistrationNumber)
    ) {
      company.push({ member, reasons: ['BUSINESS_NUMBER'] });
    }
  }
  return { person, company };
}

function memberStatusOf(row: Row): AdminSalesLeadSummaryResponse['memberStatus'] {
  if (store.links.has(row.id)) return 'LINKED';
  const { person, company } = candidatesOf(row);
  if (person.length > 0) return 'CANDIDATE';
  if (company.length > 0) return 'COMPANY_CANDIDATE';
  return 'NONE';
}

/** 연결한 회원이 있거나 같은 회사명의 기업 회원(탈퇴 제외)이 있으면 가입이다. */
const isJoined = (row: Row): boolean =>
  store.links.has(row.id) ||
  COMPANY_MEMBER_FIXTURES.some(
    (fixture) =>
      fixture.status !== 'WITHDRAWN' &&
      normalizeCompany(fixture.companyName) === normalizeCompany(row.companyName),
  );

/** 이 행의 계약(등록 역순). 서버처럼 회원을 연결하지 않은 행은 0건이다. */
const contractsOf = (rowId: number) =>
  store.links.has(rowId)
    ? (store.contracts.get(rowId) ?? [])
        .map(contractResponseOf)
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
    : [];
/**
 * 진행 중 딜과 누적 거래액은 유료 광고(광고 신청과 어드민 등록)만 센다(서버 `SalesLeadContractMatcher.DEAL_SOURCES`,
 * LC-3730). 채용공고 등록은 세지 않는다.
 */
const paidContractsOf = (rowId: number) =>
  contractsOf(rowId).filter((contract) => contract.source !== 'COMPANY_POSTING');
const activeDealsOf = (rowId: number) =>
  paidContractsOf(rowId).filter(
    (contract) => contract.status === 'REQUESTED' || contract.status === 'NEGOTIATING',
  );
const totalPaymentOf = (rowId: number) =>
  paidContractsOf(rowId)
    .filter((contract) => contract.status === 'APPROVED')
    .reduce((sum, contract) => sum + (contract.paymentAmount ?? 0), 0);

/** 단계 옵션은 쓰는 행이 있으면 지울 수 없어 늘 찾는다. */
const stageRefOf = (row: Row) =>
  optionRef(row.stageOptionId) ?? { id: row.stageOptionId, name: '' };

/** 추가 연락수단 줄의 응답. 지운 옵션도 이름을 찾고, 옵션이 아예 없으면 서버와 같은 이름을 쓴다. */
const contactsOf = (row: Row): AdminSalesLeadContactResponse[] =>
  row.contacts.map((line) => ({
    channel: optionRef(line.channelOptionId) ?? {
      id: line.channelOptionId,
      name: '알 수 없는 추가 연락수단',
    },
    value: line.value,
  }));

function toSummary(row: Row): AdminSalesLeadSummaryResponse {
  const deals = activeDealsOf(row.id);
  return {
    id: row.id,
    kind: row.kind,
    companyName: row.companyName,
    name: row.name,
    title: row.title,
    additionalContacts: contactsOf(row),
    email: row.email,
    phone: row.phone,
    source: optionRef(row.sourceOptionId),
    category: optionRef(row.categoryOptionId),
    websiteUrl: row.websiteUrl,
    businessNumber: row.businessNumber,
    stage: stageRefOf(row),
    manager: managerOf(row.managerUserId),
    memberStatus: memberStatusOf(row),
    joined: isJoined(row),
    latestActiveDeal: deals[0],
    activeDealCount: deals.length,
    totalPaymentAmount: totalPaymentOf(row.id),
    lastContactedDate: lastContactedDateOf(row.id),
    nextScheduledNote: nextScheduledNoteOf(row.id),
    registeredAt: row.registeredAt,
    updatedAt: row.updatedAt,
  };
}

/** 목록 행에서 없을 수 있는 칸. */
const OPTIONAL_SUMMARY_KEYS = [
  'name',
  'title',
  'email',
  'phone',
  'source',
  'category',
  'websiteUrl',
  'businessNumber',
  'manager',
  'latestActiveDeal',
  'lastContactedDate',
  'nextScheduledNote',
] as const;

/**
 * 목록 행. 서버는 없는 값을 `null` 로 주지만 생성 타입은 `undefined` 만 적는다. 목록이 둘 다 견디는지 보려고 짝수 id 행은
 * 빈 칸을 `null` 로 주고 홀수 id 행은 키를 뺀다(`undefined`). 실제 서버 응답에는 `undefined` 가 없다(합성 데이터).
 */
function toListSummary(row: Row): AdminSalesLeadSummaryResponse {
  const summary = toSummary(row);
  if (row.id % 2 !== 0) return summary;
  const withNull: Record<string, unknown> = { ...summary };
  for (const key of OPTIONAL_SUMMARY_KEYS) withNull[key] ??= null;
  return withNull as unknown as AdminSalesLeadSummaryResponse;
}

/** 상세에서 없을 수 있는 칸. 목록 칸에 메모·연결 회원이 더 있다. */
const OPTIONAL_DETAIL_KEYS = [...OPTIONAL_SUMMARY_KEYS, 'memo', 'linkedMember'] as const;

/** 상세. 목록 행과 같은 규칙으로 짝수 id 행은 빈 칸을 `null` 로 준다(합성 데이터). */
function toDetail(row: Row): AdminSalesLeadDetailResponse {
  const detail = toFullDetail(row);
  if (row.id % 2 !== 0) return detail;
  const withNull: Record<string, unknown> = { ...detail };
  for (const key of OPTIONAL_DETAIL_KEYS) withNull[key] ??= null;
  return withNull as unknown as AdminSalesLeadDetailResponse;
}

/** `customFields` 는 세일즈 보드 목록 표의 사용자 정의 값이다(`salesTable.ts`). 상세의 속성 줄이 읽는다. */
function toFullDetail(row: Row): AdminSalesLeadDetailResponse {
  const linkedUserId = store.links.get(row.id);
  const { person, company } = candidatesOf(row);
  return {
    ...toSummary(row),
    memo: row.memo,
    timelineNotes: notesOf(row.id),
    advertisementContracts: contractsOf(row.id),
    activeDeals: activeDealsOf(row.id),
    sameCompanyPeople: liveRows()
      .filter(
        (other) =>
          other.id !== row.id &&
          normalizeCompany(other.companyName) === normalizeCompany(row.companyName),
      )
      .sort((a, b) => b.id - a.id)
      .map(({ id, kind, name, title }) => ({ id, kind, name, title })),
    linkedMember: linkedUserId === undefined ? undefined : memberOf(linkedUserId),
    // 연결되면 후보를 보이지 않는다. 서버도 연결된 행에는 후보를 비워 준다.
    memberCandidates: linkedUserId === undefined ? person : [],
    companyCandidates: linkedUserId === undefined ? company : [],
    customFields: customFieldsOf(row.id),
  };
}

const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ status, code, message }, { status });
const leadNotFound = () => error(404, 'SALES_LEAD_NOT_FOUND', '리드를 찾을 수 없습니다.');
const userNotFound = () => error(404, 'USER_NOT_FOUND', '사용자를 찾을 수 없습니다.');
const badRequest = (message: string) => error(400, 'BAD_REQUEST', message);

/** 빈 값은 보내지 않은 것과 같다. */
const param = (url: URL, name: string) => url.searchParams.get(name)?.trim() || undefined;

/** `keyword` 가 숫자·하이픈·공백·`+` 뿐이면 전화번호도 숫자끼리 견준다. */
function matchesKeyword(row: Row, keyword: string | undefined): boolean {
  if (!keyword) return true;
  const text = [row.companyName, row.name, row.email, ...row.contacts.map((line) => line.value)]
    .filter(Boolean)
    .join(' ');
  if (matches(text, keyword)) return true;
  if (!/^[\d\-\s+]+$/.test(keyword)) return false;
  const keywordDigits = digits(keyword);
  return keywordDigits !== '' && digits(row.phone).includes(keywordDigits);
}

/**
 * 목록 조건으로 거른 행. 등록 역순이다. `except` 에 적은 조건은 보지 않는다 — 필터 칩 수는 칩 조건을, 단계 탭 수는 단계를 뺀다.
 */
function filterRows(url: URL, except: { stage?: boolean; chips?: boolean } = {}): Row[] {
  const kind = param(url, 'kind');
  const stageOptionId = param(url, 'stageOptionId');
  const categoryOptionId = param(url, 'categoryOptionId');
  const keyword = param(url, 'keyword');
  const managerUserId = param(url, 'managerUserId');
  const memberStatus = param(url, 'memberStatus');
  const joined = param(url, 'joined');
  const hasActiveDeal = param(url, 'hasActiveDeal');
  return liveRows()
    .sort((a, b) => b.id - a.id)
    .filter((row) => !kind || row.kind === kind)
    .filter((row) => except.stage || !stageOptionId || row.stageOptionId === Number(stageOptionId))
    .filter((row) => !categoryOptionId || row.categoryOptionId === Number(categoryOptionId))
    .filter((row) => matchesKeyword(row, keyword))
    .filter((row) => !managerUserId || row.managerUserId === Number(managerUserId))
    .filter((row) => except.chips || !memberStatus || memberStatusOf(row) === memberStatus)
    .filter((row) => except.chips || !joined || isJoined(row) === (joined === 'true'))
    .filter(
      (row) =>
        except.chips ||
        !hasActiveDeal ||
        activeDealsOf(row.id).length > 0 === (hasActiveDeal === 'true'),
    );
}

const isKind = (value: unknown): value is Kind => value === 'LEAD' || value === 'CUSTOMER';
const blankToUndefined = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

const MAX_CONTACTS = 20;

/** 추가 연락수단 요청 검사. 문제가 있으면 오류 응답, 보내지 않았으면(없거나 null) undefined. */
function contactsFrom(
  lines: AdminSalesLeadContactRequest[] | null | undefined,
): Response | Row['contacts'] | undefined {
  if (lines == null) return undefined;
  if (lines.length > MAX_CONTACTS) {
    return badRequest(`[additionalContacts] ${MAX_CONTACTS}개 이하여야 합니다.`);
  }
  const contacts: Row['contacts'] = [];
  for (const line of lines) {
    const value = line.value?.trim() ?? '';
    if (value.length < 1 || value.length > 255) {
      return badRequest('[additionalContacts[].value] 1자 이상 255자 이하여야 합니다.');
    }
    if (!selectableOption('CONTACT_CHANNEL', line.channelOptionId)) return optionUnavailable();
    contacts.push({ channelOptionId: line.channelOptionId, value });
  }
  return contacts;
}

/**
 * 추가·수정 요청을 행의 칸으로 바꾼다. 빈 문자열은 값이 없는 것으로 본다. PUT 은 통째로 바꾸므로 보내지 않은 칸은 지워진다
 * (돌려주는 칸에 모든 키가 있다). 추가 연락수단만은 보내지 않으면 키가 빠져 저장된 줄이 남는다. 문제가 있으면 오류 응답을
 * 준다.
 */
function fromRequest(
  body: CreateAdminSalesLeadRequest | ReplaceAdminSalesLeadRequest,
): Response | RowFields {
  const email = blankToUndefined(body.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return badRequest('[email] 이메일 형식이 올바르지 않습니다.');
  }
  if (body.managerUserId != null && !managerOf(body.managerUserId)) {
    return badRequest('[managerUserId] 관리자 회원이 아닙니다.');
  }
  if (body.sourceOptionId != null && !selectableOption('SOURCE', body.sourceOptionId)) {
    return optionUnavailable();
  }
  if (body.categoryOptionId != null && !selectableOption('CATEGORY', body.categoryOptionId)) {
    return optionUnavailable();
  }
  const contacts = contactsFrom(body.additionalContacts);
  if (contacts instanceof Response) return contacts;
  return {
    companyName: body.companyName.trim(),
    name: blankToUndefined(body.name),
    title: blankToUndefined(body.title),
    ...(contacts === undefined ? {} : { contacts }),
    email,
    phone: blankToUndefined(body.phone),
    sourceOptionId: body.sourceOptionId ?? undefined,
    categoryOptionId: body.categoryOptionId ?? undefined,
    websiteUrl: blankToUndefined(body.websiteUrl),
    businessNumber: blankToUndefined(body.businessNumber),
    managerUserId: body.managerUserId ?? undefined,
    memo: blankToUndefined(body.memo),
  };
}

/** 세일즈 옵션 하나의 쓰는 수. 옵션 목이 목록을 줄 때와 지울 때 부른다. */
export function salesOptionUsageCount(option: SalesOption): number {
  const rows = liveRows();
  switch (option.kind) {
    case 'STAGE':
      return rows.filter((row) => row.stageOptionId === option.id).length;
    case 'SOURCE':
      return rows.filter((row) => row.sourceOptionId === option.id).length;
    case 'CONTACT_CHANNEL':
      return rows
        .flatMap((row) => row.contacts)
        .filter((line) => line.channelOptionId === option.id).length;
    case 'CATEGORY':
      return rows.filter((row) => row.categoryOptionId === option.id).length;
    case 'NOTE_CHANNEL':
      return noteChannelUsageCount(option.id);
  }
}

/**
 * 리드에 없는 비즈니스 회원(LC-3707). 탈퇴하지 않았고 지우지 않은 어느 행에도 연결되지 않은 회원이다. 지운 행에만 연결된
 * 회원은 다시 나온다(서버와 같다).
 */
const unlinkedMembers = () => {
  const linked = new Set(liveRows().flatMap((row) => store.links.get(row.id) ?? []));
  return COMPANY_MEMBER_FIXTURES.filter(
    (member) => member.status !== 'WITHDRAWN' && !linked.has(member.id),
  ).sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
};

type CompanyMemberFixture = (typeof COMPANY_MEMBER_FIXTURES)[number];
const memberAsPerson = (member: CompanyMemberFixture) => ({
  companyName: member.companyName,
  name: member.managerName,
  email: member.managerEmail,
});

/** 회원과 같은 사람으로 보이는, 아직 연결되지 않은 행 중 가장 먼저 등록된 행. */
const similarRowOf = (member: CompanyMemberFixture) =>
  liveRows()
    .filter((row) => !store.links.has(row.id) && samePerson(row, memberAsPerson(member)))
    .sort((a, b) => a.id - b.id)[0];

const MAX_MEMBERS_PER_REQUEST = 500;
const MAX_LEADS_PER_DELETE = 500;

export const salesLeadHandlers: HttpHandler[] = [
  http.get('*/api/v1/admin/sales-leads/unlinked-company-members', ({ request }) => {
    const url = new URL(request.url);
    const { page, size } = readPaging(url);
    const keyword = param(url, 'keyword');
    const items = unlinkedMembers()
      .filter(
        (member) =>
          !keyword ||
          matches(`${member.companyName} ${member.managerName} ${member.managerEmail}`, keyword),
      )
      // 픽스처에 없는 칸(알림 이메일·직함·전화·웹사이트)은 서버처럼 `null` 로 준다.
      .map((member) => ({
        userId: member.id,
        email: member.managerEmail,
        notificationEmail: null,
        organizationName: member.companyName,
        managerName: member.managerName,
        managerTitle: null,
        managerPhone: null,
        homepageUrl: null,
        businessNumber: member.businessRegistrationNumber,
        joinedAt: member.joinedAt,
        similarSalesLeadId: similarRowOf(member)?.id ?? null,
      }));
    return HttpResponse.json(ok(paginate(items, page, size)));
  }),

  http.post('*/api/v1/admin/sales-leads/member-imports', async ({ request }) => {
    const { userIds } = (await request.json()) as { userIds?: number[] };
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return badRequest('[userIds] 비울 수 없습니다.');
    }
    if (userIds.length > MAX_MEMBERS_PER_REQUEST) {
      return badRequest(`[userIds] 한 번에 ${MAX_MEMBERS_PER_REQUEST}명까지입니다.`);
    }
    let createdCount = 0;
    let linkedCount = 0;
    let skippedCount = 0;
    const unlinked = new Set(unlinkedMembers().map((member) => member.id));
    for (const userId of new Set(userIds)) {
      const member = COMPANY_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
      if (!member || !unlinked.has(userId)) {
        skippedCount += 1;
        continue;
      }
      const similar = similarRowOf(member);
      if (similar) {
        store.links.set(similar.id, userId);
        linkedCount += 1;
        continue;
      }
      // 회원 값으로 만든다. 구분 리드, 단계 시작 전, 첫 연락 수단 비움(PRD 목표 10).
      const now = kstNow();
      const id = store.nextId++;
      store.rows.push({
        id,
        kind: 'LEAD',
        companyName: member.companyName,
        name: member.managerName,
        email: member.managerEmail,
        contacts: [],
        businessNumber: member.businessRegistrationNumber,
        stageOptionId: fixedFirstStage().id,
        registeredAt: now,
        updatedAt: now,
        deleted: false,
      });
      store.links.set(id, userId);
      createdCount += 1;
    }
    return HttpResponse.json(ok({ createdCount, linkedCount, skippedCount }));
  }),

  // 여러 건 소프트 삭제(LC-3707). 없거나 이미 지운 id 는 건너뛰고, 겹친 id 는 한 번만 센다.
  http.post('*/api/v1/admin/sales-leads/deletions', async ({ request }) => {
    const { salesLeadIds } = (await request.json()) as { salesLeadIds?: number[] };
    if (!Array.isArray(salesLeadIds) || salesLeadIds.length === 0) {
      return badRequest('[salesLeadIds] 비울 수 없습니다.');
    }
    if (salesLeadIds.length > MAX_LEADS_PER_DELETE) {
      return badRequest(`[salesLeadIds] 한 번에 ${MAX_LEADS_PER_DELETE}건까지입니다.`);
    }
    let deletedCount = 0;
    let skippedCount = 0;
    for (const id of new Set(salesLeadIds)) {
      const row = findRow(id);
      if (row) {
        row.deleted = true;
        deletedCount += 1;
      } else {
        skippedCount += 1;
      }
    }
    return HttpResponse.json(ok({ deletedCount, skippedCount }));
  }),

  // `:salesLeadId` 보다 앞에 둔다. 아니면 `filter-counts`·`stage-counts` 를 id 로 받는다.
  http.get('*/api/v1/admin/sales-leads/filter-counts', ({ request }) => {
    const rows = filterRows(new URL(request.url), { chips: true });
    const joined = rows.filter(isJoined).length;
    const statuses = rows.map(memberStatusOf);
    const counts: AdminSalesLeadFilterCountResponse = {
      total: rows.length,
      joined,
      notJoined: rows.length - joined,
      activeDeal: rows.filter((row) => activeDealsOf(row.id).length > 0).length,
      candidate: statuses.filter((status) => status === 'CANDIDATE').length,
      companyCandidate: statuses.filter((status) => status === 'COMPANY_CANDIDATE').length,
    };
    return HttpResponse.json(ok(counts));
  }),

  http.get('*/api/v1/admin/sales-leads/stage-counts', ({ request }) => {
    const rows = filterRows(new URL(request.url), { stage: true });
    const counts: AdminSalesLeadStageCountResponse = {
      total: rows.length,
      counts: liveOptionsOf('STAGE').map((option) => ({
        stageOptionId: option.id,
        name: option.name,
        count: rows.filter((row) => row.stageOptionId === option.id).length,
      })),
    };
    return HttpResponse.json(ok(counts));
  }),

  http.post('*/api/v1/admin/sales-leads/csv-import', async ({ request }) => {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return badRequest('[file] 파일을 올려 주세요.');
    }
    const policy =
      new URL(request.url).searchParams.get('duplicatePolicy') ??
      form.get('duplicatePolicy') ??
      'SKIP';
    if (policy !== 'SKIP' && policy !== 'OVERWRITE' && policy !== 'CREATE') {
      return badRequest('[duplicatePolicy] 고를 수 없는 값입니다.');
    }
    const parsed = parseCsv(await file.text());
    if ('errors' in parsed) return badRequest(`[file] ${summarize(parsed.errors)}`);
    let createdCount = 0;
    let overwrittenCount = 0;
    const skippedRowNumbers: number[] = [];
    const seen: Pick<Row, 'companyName' | 'name' | 'email'>[] = [];
    for (const item of parsed.rows) {
      // 파일 앞 행과 같은 사람이면 정책과 상관없이 건너뛴다.
      if (seen.some((other) => samePerson(other, item.row))) {
        skippedRowNumbers.push(item.rowNumber);
        continue;
      }
      seen.push(item.row);
      const existing =
        policy === 'CREATE'
          ? undefined
          : liveRows()
              .filter((row) => samePerson(row, item.row))
              .sort((a, b) => a.id - b.id)[0];
      if (existing && policy === 'SKIP') {
        skippedRowNumbers.push(item.rowNumber);
        continue;
      }
      if (existing) {
        overwriteFromCsv(existing, item);
        overwrittenCount += 1;
        continue;
      }
      const now = kstNow();
      const id = store.nextId++;
      store.rows.push({ ...item.row, id, registeredAt: now, updatedAt: now, deleted: false });
      if (item.record) appendNote(id, { type: 'RECORD', ...item.record });
      if (item.scheduled) appendNote(id, { type: 'SCHEDULED', ...item.scheduled });
      createdCount += 1;
    }
    return HttpResponse.json(
      ok({
        createdCount,
        overwrittenCount,
        skippedCount: skippedRowNumbers.length,
        skippedRowNumbers,
      }),
    );
  }),

  http.get('*/api/v1/admin/sales-leads', ({ request }) => {
    const url = new URL(request.url);
    const { page, size } = readPaging(url);
    return HttpResponse.json(ok(paginate(filterRows(url).map(toListSummary), page, size)));
  }),

  http.post('*/api/v1/admin/sales-leads', async ({ request }) => {
    const body = (await request.json()) as CreateAdminSalesLeadRequest;
    if (!body.companyName?.trim() || !body.name?.trim()) {
      return badRequest('회사명과 이름은 비울 수 없습니다.');
    }
    if (body.kind != null && !isKind(body.kind)) return badRequest('[kind] 고를 수 없는 값입니다.');
    const fields = fromRequest(body);
    if (fields instanceof Response) return fields;
    if (body.stageOptionId != null && !selectableOption('STAGE', body.stageOptionId)) {
      return optionUnavailable();
    }
    const now = kstNow();
    const row: Row = {
      id: store.nextId++,
      kind: body.kind ?? 'LEAD',
      ...fields,
      contacts: fields.contacts ?? [],
      // 단계를 비우면 고정 첫 단계다. 추가할 때의 단계는 상태변경 메모를 남기지 않는다.
      stageOptionId: body.stageOptionId ?? fixedFirstStage().id,
      registeredAt: now,
      updatedAt: now,
      deleted: false,
    };
    store.rows.push(row);
    return HttpResponse.json(ok(toDetail(row)), { status: 201 });
  }),

  http.get('*/api/v1/admin/sales-leads/:salesLeadId', ({ params }) => {
    const row = findRow(params.salesLeadId);
    return row ? HttpResponse.json(ok(toDetail(row))) : leadNotFound();
  }),

  http.put('*/api/v1/admin/sales-leads/:salesLeadId', async ({ params, request }) => {
    const row = findRow(params.salesLeadId);
    if (!row) return leadNotFound();
    const body = (await request.json()) as ReplaceAdminSalesLeadRequest;
    if (!body.companyName?.trim()) return badRequest('[companyName] 회사명은 비울 수 없습니다.');
    const fields = fromRequest(body);
    if (fields instanceof Response) return fields;
    // 구분과 단계는 그대로 둔다.
    Object.assign(row, fields, { updatedAt: kstNow() });
    return HttpResponse.json(ok(toDetail(row)));
  }),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId', ({ params }) => {
    const row = findRow(params.salesLeadId);
    if (!row) return leadNotFound();
    // 소프트 삭제. 메모는 지우지 않는다.
    row.deleted = true;
    return HttpResponse.json(ok(null));
  }),

  http.patch('*/api/v1/admin/sales-leads/:salesLeadId/stage', async ({ params, request }) => {
    const body = (await request.json()) as AdminSalesLeadStageRequest;
    const failed = changeSalesLeadStage(Number(params.salesLeadId), body);
    if (failed) return failed;
    const row = findRow(params.salesLeadId);
    return row ? HttpResponse.json(ok(toDetail(row))) : leadNotFound();
  }),

  http.patch('*/api/v1/admin/sales-leads/:salesLeadId/kind', async ({ params, request }) => {
    const row = findRow(params.salesLeadId);
    if (!row) return leadNotFound();
    const body = (await request.json()) as AdminSalesLeadKindRequest;
    if (!isKind(body.kind)) return badRequest('[kind] 고를 수 없는 값입니다.');
    if (body.kind !== row.kind) {
      Object.assign(row, { kind: body.kind, updatedAt: kstNow() });
      appendNote(row.id, {
        type: 'RECORD',
        date: kstDay(0),
        content: body.kind === 'CUSTOMER' ? '고객사로 바꿈' : '리드로 되돌림',
      });
    }
    return HttpResponse.json(ok(toDetail(row)));
  }),

  http.put('*/api/v1/admin/sales-leads/:salesLeadId/member-link', async ({ params, request }) => {
    const row = findRow(params.salesLeadId);
    if (!row) return leadNotFound();
    const { userId } = (await request.json()) as { userId: number };
    if (!memberOf(userId)) return userNotFound();
    store.links.set(row.id, userId);
    return HttpResponse.json(ok(toDetail(row)));
  }),

  http.delete('*/api/v1/admin/sales-leads/:salesLeadId/member-link', ({ params }) => {
    const row = findRow(params.salesLeadId);
    if (!row) return leadNotFound();
    // 연결이 없어도 200 이다.
    store.links.delete(row.id);
    return HttpResponse.json(ok(null));
  }),

  http.post(
    '*/api/v1/admin/sales-leads/:salesLeadId/member-candidate-dismissals',
    async ({ params, request }) => {
      const row = findRow(params.salesLeadId);
      if (!row) return leadNotFound();
      const { userId } = (await request.json()) as { userId: number };
      if (!memberOf(userId)) return userNotFound();
      const set = store.dismissed.get(row.id) ?? new Set<number>();
      set.add(userId);
      store.dismissed.set(row.id, set);
      return HttpResponse.json(ok(toDetail(row)));
    },
  ),
];

/** 서버 양식의 열. 순서는 자유이고 없는 열은 빈 값이다. */
const CSV_COLUMNS = [
  '회사명',
  '이름',
  '직함',
  '추가 연락수단',
  '추가 연락처',
  '이메일',
  '전화',
  '구분',
  '첫 연락 수단',
  '카테고리',
  '웹사이트',
  '사업자등록번호',
  '단계',
  '다음 액션일',
  '다음 액션',
  '메모',
  '컨택일',
  '컨택 기록',
] as const;
type CsvColumn = (typeof CSV_COLUMNS)[number];

/** 예전 양식의 열 이름 → 지금 열 이름(서버 `SalesLeadCsvParser.COLUMN_ALIASES`). */
const CSV_COLUMN_ALIASES: Record<string, CsvColumn> = {
  출처: '첫 연락 수단',
  '연락 채널': '추가 연락수단',
  연락처: '추가 연락처',
};
const CSV_MAX_ROWS = 2000;
const CSV_MAX_TEXT = 10_000;
const CSV_MAX_ERRORS = 50;
/** 카테고리가 enum 이던 때의 이름(서버 `SalesLeadCsvParser.LEGACY_CATEGORY_NAMES`). 그 이름의 옵션으로 찾는다. */
const LEGACY_CATEGORY_NAMES: Record<string, string> = {
  EDUCATION_PLATFORM: '교육 플랫폼',
  ETC: '기타',
};
const KIND_LABELS: Record<Kind, string> = { LEAD: '리드', CUSTOMER: '고객사' };
const DATE_PATTERN = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/;

interface CsvRow {
  /** 헤더를 1행으로 센 행 번호. */
  rowNumber: number;
  row: Omit<Row, 'id' | 'registeredAt' | 'updatedAt' | 'deleted'>;
  /** 구분·단계 칸에 값이 있었는지. 덮어쓰기는 값이 있을 때만 바꾼다. */
  given: { kind: boolean; stage: boolean };
  record?: { date: string; content: string };
  scheduled?: { date: string; content: string };
}

/** 따옴표로 감싼 칸(칸 안 쉼표·줄바꿈·`""`)을 읽는 CSV 레코드 분리. */
function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      cells.push(cell);
      records.push(cells);
      cells = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || cells.length > 0) {
    cells.push(cell);
    records.push(cells);
  }
  return records;
}

/** 오류 메시지가 끝없이 길어지지 않게 앞 50건만 담는다. */
function summarize(errors: string[]): string {
  const shown = errors.slice(0, CSV_MAX_ERRORS).join(', ');
  return errors.length > CSV_MAX_ERRORS ? `${shown} 외 ${errors.length - CSV_MAX_ERRORS}건` : shown;
}

/** 서버 `SalesLeadCsvParser` 를 따른다. 문제가 하나라도 있으면 모든 문제를 돌려주고 행은 주지 않는다. */
function parseCsv(raw: string): { rows: CsvRow[] } | { errors: string[] } {
  const records = parseRecords(raw.replace(/^﻿/, ''));
  while (records.length > 0 && records.at(-1)?.every((cell) => !cell.trim())) records.pop();
  if (records.length === 0) return { errors: ['파일이 비어 있습니다.'] };

  // 이름을 바꾼 열은 예전 이름도 새 이름 열로 읽는다(LC-3706). 둘 다 있으면 같은 열이 두 번이다.
  const header = (records[0] ?? [])
    .map((cell) => cell.trim())
    .map((cell) => CSV_COLUMN_ALIASES[cell] ?? cell);
  const unknown = header.filter((cell) => cell && !CSV_COLUMNS.includes(cell as CsvColumn));
  if (unknown.length > 0) {
    return {
      errors: [
        `양식에 없는 열이 있습니다: ${unknown.join(', ')}. 사용할 수 있는 열: ${CSV_COLUMNS.join(', ')}`,
      ],
    };
  }
  const named = header.filter(Boolean);
  const duplicated = [...new Set(named.filter((cell, index) => named.indexOf(cell) !== index))];
  if (duplicated.length > 0) {
    return { errors: [`같은 열이 두 번 있습니다: ${duplicated.join(', ')}`] };
  }
  if (!header.includes('회사명')) return { errors: ["필수 열 '회사명'이 없습니다."] };

  // 행 번호는 헤더를 1행으로 센 레코드 순서다. 빈 행도 번호를 차지한다.
  const dataRows = records
    .slice(1)
    .map((cells, index) => ({ rowNumber: index + 2, cells }))
    .filter(({ cells }) => cells.some((cell) => cell.trim()));
  if (dataRows.length === 0) return { errors: ['헤더 아래에 리드 행이 없습니다.'] };
  if (dataRows.length > CSV_MAX_ROWS) {
    return {
      errors: [`리드 행은 ${CSV_MAX_ROWS}행 이하여야 합니다. (지금 ${dataRows.length}행)`],
    };
  }

  const optionIds = (kind: SalesOptionKind) =>
    new Map(liveOptionsOf(kind).map((option) => [option.name, option.id]));
  const stageIds = optionIds('STAGE');
  const sourceIds = optionIds('SOURCE');
  const contactChannelIds = optionIds('CONTACT_CHANNEL');
  const categoryIds = optionIds('CATEGORY');
  const today = kstDay(0);
  const errors: string[] = [];

  const rows = dataRows.flatMap(({ rowNumber, cells }): CsvRow[] => {
    let failed = false;
    const fail = (column: CsvColumn | undefined, reason: string) => {
      failed = true;
      errors.push(column ? `${rowNumber}행 ${column}: ${reason}` : `${rowNumber}행: ${reason}`);
    };
    const raw = (column: CsvColumn) => {
      const index = header.indexOf(column);
      return index < 0 ? undefined : cells[index]?.trim() || undefined;
    };
    const text = (column: CsvColumn, max: number) => {
      const value = raw(column);
      if (value && value.length > max) {
        fail(column, `${max}자 이하여야 합니다.`);
        return undefined;
      }
      return value;
    };
    /** 옵션 이름으로 찾는다. 없는 이름이면 고를 수 있는 이름을 담아 행 오류로 남긴다. */
    const optionId = (column: CsvColumn, ids: Map<string, number>) => {
      const value = raw(column);
      if (!value) return undefined;
      const id = ids.get(value);
      if (id === undefined) {
        fail(column, `'${value}'은(는) 없는 ${column}입니다. (${[...ids.keys()].join(', ')})`);
      }
      return id;
    };
    /** 화면 라벨(`기타`)이나 enum 이름(`ETC`)을 받는다. */
    const enumValue = <T extends string>(column: CsvColumn, labels: Record<T, string>) => {
      const value = raw(column);
      if (!value) return undefined;
      const found = (Object.keys(labels) as T[]).find(
        (key) => labels[key] === value || key.toLowerCase() === value.toLowerCase(),
      );
      if (!found) {
        fail(column, `'${value}'은(는) 쓸 수 없는 값입니다. (${Object.values(labels).join(', ')})`);
      }
      return found;
    };
    /** 카테고리 옵션 이름으로 찾는다. 예전 enum 이름(`EDUCATION_PLATFORM`·`ETC`)은 그때의 화면 이름으로 바꿔 찾는다. */
    const categoryOptionId = () => {
      const value = raw('카테고리');
      if (!value) return undefined;
      const id = categoryIds.get(LEGACY_CATEGORY_NAMES[value.toUpperCase()] ?? value);
      if (id === undefined) {
        fail(
          '카테고리',
          `'${value}'은(는) 없는 카테고리입니다. (${[...categoryIds.keys()].join(', ')})`,
        );
      }
      return id;
    };
    const date = (column: CsvColumn) => {
      const value = raw(column);
      if (!value) return undefined;
      const match = DATE_PATTERN.exec(value);
      const iso = match
        ? `${match[1]}-${match[2]?.padStart(2, '0')}-${match[3]?.padStart(2, '0')}`
        : undefined;
      // `2025-02-30` 처럼 없는 날은 Date 가 다음 달로 넘기므로 되돌려 견준다.
      if (
        !iso ||
        Number.isNaN(Date.parse(iso)) ||
        new Date(iso).toISOString().slice(0, 10) !== iso
      ) {
        fail(column, `'${value}'은(는) 날짜가 아닙니다. (예: 2025-11-14)`);
        return undefined;
      }
      return iso;
    };

    if (cells.length > header.length && cells.slice(header.length).some((cell) => cell.trim())) {
      fail(undefined, '헤더보다 칸이 많습니다.');
    }
    if (!raw('회사명')) fail('회사명', '비어 있습니다.');
    // 칸은 서버와 같은 순서로 읽어 오류 문구도 같은 순서로 쌓인다.
    const row: CsvRow['row'] = {
      companyName: text('회사명', 150) ?? '',
      name: text('이름', 50),
      title: text('직함', 50),
      contacts: [],
      email: text('이메일', 255),
      phone: text('전화', 20),
      sourceOptionId: optionId('첫 연락 수단', sourceIds),
      categoryOptionId: categoryOptionId(),
      websiteUrl: text('웹사이트', 2048),
      businessNumber: text('사업자등록번호', 20),
      kind: enumValue('구분', KIND_LABELS) ?? 'LEAD',
      // 비우면 고정 첫 단계(시작 전)다.
      stageOptionId: optionId('단계', stageIds) ?? fixedFirstStage().id,
    };
    // 추가 연락처 값이 있을 때만 한 줄이다. 종류가 비면 `기타` 옵션이다.
    const contactValue = text('추가 연락처', 255);
    if (contactValue) {
      const channelOptionId = raw('추가 연락수단')
        ? optionId('추가 연락수단', contactChannelIds)
        : contactChannelIds.get('기타');
      if (channelOptionId === undefined && !raw('추가 연락수단')) {
        fail('추가 연락수단', "비어 있고 '기타' 옵션이 없습니다.");
      }
      if (channelOptionId !== undefined) row.contacts = [{ channelOptionId, value: contactValue }];
    }
    // 컨택일만 있고 기록이 없으면 남길 것이 없어 날짜는 버린다.
    const contactedDate = date('컨택일');
    const activity = text('컨택 기록', CSV_MAX_TEXT);
    // 다음 액션일이 있으면 예정 메모로 옮기고, 날짜 없이 내용만 있으면 메모 끝에 붙인다.
    const nextActionDate = date('다음 액션일');
    const nextAction = text('다음 액션', CSV_MAX_TEXT);
    const memo = [
      text('메모', CSV_MAX_TEXT),
      nextAction && !nextActionDate ? `다음 액션: ${nextAction}` : undefined,
    ]
      .filter(Boolean)
      .join('\n');
    if (failed) return [];
    return [
      {
        rowNumber,
        row: { ...row, memo: memo || undefined },
        given: { kind: Boolean(raw('구분')), stage: Boolean(raw('단계')) },
        record: activity ? { date: contactedDate ?? today, content: activity } : undefined,
        scheduled: nextActionDate
          ? { date: nextActionDate, content: nextAction ?? '다음 액션' }
          : undefined,
      },
    ];
  });
  return errors.length > 0 ? { errors } : { rows };
}

/**
 * 같은 사람(LC-3707, 서버 `SalesLeadPersonIndex`). 이메일이 둘 다 있고 같거나(대소문자 무시), 회사명(법인 표기·공백 무시)과 이름(앞뒤
 * 공백·대소문자 무시)이 둘 다 같다. 이름이 비면 회사명만으로는 같다고 보지 않는다.
 */
function samePerson(
  a: Pick<Row, 'companyName' | 'name' | 'email'>,
  b: Pick<Row, 'companyName' | 'name' | 'email'>,
): boolean {
  const emailA = a.email?.trim().toLowerCase();
  if (emailA && emailA === b.email?.trim().toLowerCase()) return true;
  const nameA = a.name?.trim().toLowerCase();
  return Boolean(
    nameA &&
    nameA === b.name?.trim().toLowerCase() &&
    normalizeCompany(a.companyName).toLowerCase() === normalizeCompany(b.companyName).toLowerCase(),
  );
}

/**
 * 덮어쓰기. 파일에서 값이 있는 칸만 바꾸고 빈 칸은 기존 값을 둔다. 추가 연락수단 줄은 같은 값이 없으면 끝에 붙인다. 구분·단계도 파일에 값이 있으면 바꾸고, 단계가 바뀌면
 * 상태변경 메모 대신 기록 메모 `CSV 가져오기로 바꿈` 하나를 남긴다. 파일의 기록·예정 메모는 날짜·구분·내용이 모두 같은
 * 메모가 있으면 넣지 않는다.
 */
function overwriteFromCsv(row: Row, item: CsvRow): void {
  const { kind, stageOptionId, contacts, ...fields } = item.row;
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== '') Object.assign(row, { [key]: value });
  }
  // 추가 연락수단은 같은 값(대소문자 무시)의 줄이 없고 20줄이 안 될 때만 끝에 붙인다.
  for (const line of contacts) {
    const same = row.contacts.some((each) => each.value.toLowerCase() === line.value.toLowerCase());
    if (!same && row.contacts.length < MAX_CONTACTS) row.contacts = [...row.contacts, line];
  }
  if (item.given.kind) row.kind = kind;
  const today = kstDay(0);
  if (item.given.stage && stageOptionId !== row.stageOptionId) {
    row.stageOptionId = stageOptionId;
    appendNote(row.id, { type: 'RECORD', date: today, content: 'CSV 가져오기로 바꿈' });
  }
  const notes = notesOf(row.id);
  const hasNote = (type: 'RECORD' | 'SCHEDULED', note: { date: string; content: string }) =>
    notes.some(
      (each) => each.type === type && each.date === note.date && each.content === note.content,
    );
  if (item.record && !hasNote('RECORD', item.record)) {
    appendNote(row.id, { type: 'RECORD', ...item.record });
  }
  if (item.scheduled && !hasNote('SCHEDULED', item.scheduled)) {
    appendNote(row.id, { type: 'SCHEDULED', ...item.scheduled });
  }
  row.updatedAt = kstNow();
}

/** 타임라인 메모 핸들러가 행이 있는지(지우지 않았는지) 볼 때 쓴다. */
export const salesLeadExists = (salesLeadId: number): boolean => findRow(salesLeadId) !== undefined;

/** 리드·고객사 행에 연결한 오공고 회원. 딜에서 만든 광고 계약의 회원이 된다(`./salesDeals.ts`, LC-3730). */
export const linkedUserIdOf = (salesLeadId: number): number | undefined =>
  store.links.get(salesLeadId);

/**
 * 단계 바꾸기. 리드 단계 `PATCH` 와 세일즈 보드 카드 옮기기가 같은 서버 명령(`SalesLeadStageManager`)이라 목도 이 함수
 * 하나를 함께 쓴다. 같은 단계면 메모 없이 그대로 둔다. 문제가 있으면 오류 응답을, 없으면 undefined 를 준다.
 */
export function changeSalesLeadStage(
  salesLeadId: number,
  body: AdminSalesLeadStageRequest,
): Response | undefined {
  const row = findRow(salesLeadId);
  if (!row) return leadNotFound();
  if (body.stageOptionId == null) return badRequest('[stageOptionId] 비울 수 없습니다.');
  const next = selectableOption('STAGE', body.stageOptionId);
  if (!next) return optionUnavailable();
  if (next.id !== row.stageOptionId) {
    appendStageChange(row.id, stageRefOf(row).name, next.name, body.content);
    Object.assign(row, { stageOptionId: next.id, updatedAt: kstNow() });
  }
  return undefined;
}

/** 세일즈 보드 목이 카드를 묶을 때 읽는 행 하나. 행 저장소를 그대로 내보내지 않고 카드에 필요한 값만 준다. */
export interface SalesBoardRow {
  id: number;
  kind: Kind;
  companyName: string;
  name?: string;
  title?: string;
  email?: string;
  stageOptionId: number;
  sourceOptionId?: number;
  categoryOptionId?: number;
  managerUserId?: number;
  manager?: AdminSalesLeadManagerResponse;
  memberLinked: boolean;
  /** 등록 역순. 상태·경로 무관(반려 포함)이다. 회원을 연결하지 않은 행은 비어 있다. */
  contracts: AdminSalesLeadContractResponse[];
  registeredAt: string;
}

/** 지우지 않은 행 전부. 보드는 쪽을 나누지 않는다. */
export const salesBoardRows = (): SalesBoardRow[] =>
  liveRows().map((row) => ({
    id: row.id,
    kind: row.kind,
    companyName: row.companyName,
    name: row.name,
    title: row.title,
    email: row.email,
    stageOptionId: row.stageOptionId,
    sourceOptionId: row.sourceOptionId,
    categoryOptionId: row.categoryOptionId,
    managerUserId: row.managerUserId,
    manager: managerOf(row.managerUserId),
    memberLinked: store.links.has(row.id),
    contracts: contractsOf(row.id),
    registeredAt: row.registeredAt,
  }));

/** 테스트에서 처음 상태로 돌린다. */
export function resetSalesLeadStore(): void {
  store = seed();
}
