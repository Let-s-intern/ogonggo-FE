import type {
  AdminAdvertisementContractDetailResponse,
  AdminAdvertisementContractProductResponse,
  AdminAdvertisementContractSummaryResponse,
} from '../../generated/admin/models';

/**
 * 계약 경로. 생성 타입의 둘(광고 신청, 비즈니스 공고 등록)에 어드민 직접 추가(`MANUAL`)를 더한 손 타입이다(BE 전, 코드젠 뒤
 * 생성 타입으로 바꾼다).
 */
export type ContractSource = AdminAdvertisementContractDetailResponse['source'] | 'MANUAL';

/**
 * 계약에 더한 칸(BE 전 손 타입). 모든 계약: 연결 리드·고객사 행(`salesLeadId`), 매출 표 사용자 속성(`customFields`). 직접 추가
 * 계약만: 기간, 메모, 옛 딜 id(겹치지 않음). 다른 경로의 계약은 직접 추가 칸이 `null` 이다.
 */
export interface ContractRevenueFields {
  salesLeadId: number | null;
  customFields: Record<string, unknown>;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
}

/** 목록 한 줄. 직접 추가 계약은 홍보 대상이 없어 `null` 이다. */
export type ContractSummary = Omit<
  AdminAdvertisementContractSummaryResponse,
  'source' | 'promotionTarget'
> & {
  source: ContractSource;
  promotionTarget: AdminAdvertisementContractSummaryResponse['promotionTarget'] | null;
};

/** 목 저장소의 계약 상품. 리포트 칸은 응답할 때 `../admin/advertisementReports.ts` 가 얹는다. */
export type StoredContractProduct = Omit<
  AdminAdvertisementContractProductResponse,
  'reportAvailable' | 'reportUnavailableReason'
>;

/** 목 저장소의 계약. `targets` 와 상품의 리포트 칸은 응답할 때 얹는다. */
export type StoredContract = Omit<
  AdminAdvertisementContractDetailResponse,
  'targets' | 'products' | 'source' | 'promotionTarget'
> &
  Partial<ContractRevenueFields> & {
    source: ContractSource;
    /** 직접 추가 계약은 홍보 대상이 없다. */
    promotionTarget: AdminAdvertisementContractDetailResponse['promotionTarget'] | null;
    products: StoredContractProduct[];
  };

/**
 * 광고 계약 목의 시드(BE LC-3583·3584). 어드민 계약 목록·상세와 배너 노출의 연결 계약 고르기가 본다.
 *
 * 신청 폼(`APPLICATION_FORM`)으로 들어온 계약과 기업회원 공고 등록(`COMPANY_POSTING`)이 만든 계약을 섞어 둔다. 비즈니스
 * 공고 계약은 신청서 칸(담당자, 세금계산서 등)이 비어 있고 상태가 공고 검수를 따라간다.
 *
 * 계약 상품(`products`)의 상품 id 는 `./advertisement-exposures.ts` 의 상품 시드를 가리킨다.
 *
 * 어드민이 직접 추가한 계약(`MANUAL`)도 같은 저장소에 둔다(`MANUAL_SEED`, 옛 세일즈 대시보드 딜을 옮긴 모양). 매출 표의 사용자
 * 속성 값(`customFields`)은 `../admin/advertisementContractRevenue.ts` 의 표 문서 속성 id 를 키로 쓴다.
 */

/** 매출 표 문서 시드의 속성 id. 옛 대시보드의 유형·구분·결제 여부·계산서 상태와 옛 딜 상태(세부 상태)다. */
export const REVENUE_PROPERTY = {
  type: 'c_type',
  segment: 'c_segment',
  paid: 'c_paid',
  invoice: 'c_invoice',
  detailStatus: 'c_detail_status',
} as const;

/** 옛 딜 상태 → 계약 상태와 `세부 상태` 선택지 id(PRD 3장 대응표). */
export const LEGACY_DEAL_STATUS: Record<
  string,
  { label: string; status: StoredContract['status']; option: string }
> = {
  NOT_STARTED: { label: '시작 전', status: 'REQUESTED', option: 'o_d_not_started' },
  DISCUSSING: { label: '논의 진행 중', status: 'NEGOTIATING', option: 'o_d_discussing' },
  IN_PROGRESS: { label: '사업 진행 중', status: 'APPROVED', option: 'o_d_in_progress' },
  AD_DONE: { label: '광고 완료', status: 'APPROVED', option: 'o_d_ad_done' },
  REPORT_DONE: { label: '보고 완료', status: 'APPROVED', option: 'o_d_report_done' },
  DONE: { label: '완료', status: 'APPROVED', option: 'o_d_done' },
  DROP: { label: 'Drop', status: 'REJECTED', option: 'o_d_drop' },
  FAIL: { label: 'Fail', status: 'REJECTED', option: 'o_d_fail' },
};

const CONTRACT_SEED: StoredContract[] = [
  {
    id: 1,
    source: 'APPLICATION_FORM',
    status: 'APPROVED',
    promotionTarget: 'JOB',
    companyName: '새싹컴퍼니',
    recruitmentTitle: '2027 상반기 신입 백엔드 개발자',
    recruitmentUrl: 'https://careers.example.com/saessak/backend',
    recruitmentDeadline: '2026-12-15',
    purpose: 'FIT_APPLICANTS',
    categories: ['BANNER', 'JOB_POSTING'],
    scheduleRequest: '11월 셋째 주부터 2주간 공고 상세 배너',
    advertisementRequest: '컴퓨터공학 전공자에게 많이 보였으면 합니다.',
    managerName: '김새싹',
    email: 'hr@saessak.example.com',
    phoneNumber: '010-1234-5678',
    invoiceMethod: 'TAX_INVOICE',
    creativeMethod: 'PROVIDE_DIRECTLY',
    paymentAmount: 400000,
    customFields: { c_type: 'o_ad_job', c_segment: 'o_b2b', c_paid: true },
    registeredAt: '2026-11-02T10:12:00',
    updatedAt: '2026-11-04T15:30:00',
    products: [
      {
        contractProductId: 1,
        productId: 3,
        productName: '공고 상세 배너',
        category: 'BANNER',
        productDeleted: false,
        startDate: '2026-11-05',
        endDate: '2026-11-18',
        addedAt: '2026-11-04T15:20:00',
      },
    ],
  },
  {
    id: 2,
    source: 'APPLICATION_FORM',
    status: 'NEGOTIATING',
    promotionTarget: 'BOOTCAMP',
    companyName: '코드캠프',
    recruitmentTitle: '프론트엔드 부트캠프 12기',
    recruitmentUrl: 'https://codecamp.example.com/fe-12',
    recruitmentDeadline: '2026-12-01',
    purpose: 'BRAND_AWARENESS',
    categories: ['BANNER', 'INSTAGRAM_1'],
    scheduleRequest: '모집 마감 전까지',
    managerName: '박코드',
    email: 'ad@codecamp.example.com',
    phoneNumber: '02-555-0101',
    invoiceMethod: 'NEGOTIATE',
    creativeMethod: 'REQUEST_PRODUCTION',
    registeredAt: '2026-11-05T09:40:00',
    updatedAt: '2026-11-06T11:00:00',
    products: [],
  },
  {
    id: 3,
    source: 'APPLICATION_FORM',
    status: 'REQUESTED',
    promotionTarget: 'JOB',
    companyName: '오렌지랩',
    recruitmentTitle: '데이터 분석 인턴',
    purpose: 'FAST_APPLICANTS',
    categories: ['KAKAO_1'],
    managerName: '이오렌',
    email: 'people@orangelab.example.com',
    phoneNumber: '010-2222-3333',
    invoiceMethod: 'TAX_INVOICE',
    creativeMethod: 'REQUEST_PRODUCTION',
    registeredAt: '2026-11-08T17:05:00',
    updatedAt: '2026-11-08T17:05:00',
    products: [],
  },
  {
    id: 4,
    source: 'COMPANY_POSTING',
    status: 'APPROVED',
    promotionTarget: 'JOB',
    userId: 101,
    targetId: 2,
    companyName: '새싹컴퍼니',
    recruitmentTitle: '사업개발 매니저(경력 3년 이상)',
    recruitmentDeadline: '2026-11-30',
    categories: ['JOB_POSTING'],
    registeredAt: '2026-11-03T13:00:00',
    updatedAt: '2026-11-03T16:20:00',
    products: [
      {
        contractProductId: 2,
        productId: 7,
        productName: '비즈니스 공고 등록',
        category: 'JOB_POSTING',
        productDeleted: false,
        addedAt: '2026-11-03T16:20:00',
      },
    ],
  },
  {
    id: 5,
    source: 'APPLICATION_FORM',
    status: 'REJECTED',
    promotionTarget: 'JOB',
    companyName: '블루오션',
    recruitmentTitle: '영업 담당자',
    purpose: 'FAST_APPLICANTS',
    categories: ['BANNER'],
    managerName: '최블루',
    email: 'sales@blueocean.example.com',
    phoneNumber: '010-9999-0000',
    invoiceMethod: 'TAX_INVOICE',
    creativeMethod: 'PROVIDE_DIRECTLY',
    paymentAmount: 0,
    registeredAt: '2026-10-28T08:30:00',
    updatedAt: '2026-10-30T10:00:00',
    products: [],
  },
  {
    // 회원(기업회원 101)이 낸 승인 신청. 결제 금액이 아직 없다. 리드 1 의 연결 회원이라 회원 연결로 그 행에 붙는다.
    id: 6,
    source: 'APPLICATION_FORM',
    status: 'APPROVED',
    promotionTarget: 'JOB',
    userId: 101,
    companyName: '롯데컬처웍스',
    recruitmentTitle: '영화관 운영 매니저 공채',
    recruitmentUrl: 'https://careers.example.com/lotte/manager',
    recruitmentDeadline: '2026-12-20',
    purpose: 'FAST_APPLICANTS',
    categories: ['BANNER'],
    managerName: '신재현',
    email: 'hr@lottecw.example.com',
    phoneNumber: '02-777-0101',
    invoiceMethod: 'TAX_INVOICE',
    creativeMethod: 'REQUEST_PRODUCTION',
    customFields: { c_type: 'o_ad_job', c_segment: 'o_b2b', c_paid: false },
    registeredAt: '2026-11-20T10:00:00',
    updatedAt: '2026-11-25T14:00:00',
    products: [
      {
        contractProductId: 3,
        productId: 1,
        productName: '채용공고 홈 상단 배너',
        category: 'BANNER',
        productDeleted: false,
        startDate: '2026-12-01',
        endDate: '2026-12-14',
        addedAt: '2026-11-25T13:50:00',
      },
    ],
  },
];

type ManualSeedRow = [
  salesLeadId: number,
  companyName: string,
  title: string,
  amount: number | null,
  legacyStatus: keyof typeof LEGACY_DEAL_STATUS,
  period: [string, string] | null,
  type: string,
  segment: string,
  paid: boolean,
  invoice: string | null,
];

/** 옛 대시보드 딜을 옮긴 직접 추가 계약. 회사명은 연결한 리드 목 행(`../admin/salesLeads.ts`)의 것이다. */
const MANUAL_ROWS: ManualSeedRow[] = [
  [
    3,
    '클래스101',
    '취업 특강 6월',
    1_200_000,
    'DONE',
    ['2026-06-10', '2026-06-10'],
    'o_edu',
    'o_b2u',
    true,
    'o_issued',
  ],
  [
    3,
    '클래스101',
    '부트캠프 모집 광고 대행',
    3_000_000,
    'REPORT_DONE',
    ['2026-07-01', '2026-07-31'],
    'o_ad_edu',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    4,
    '와디즈',
    '채용공고 광고 대행 7월',
    1_500_000,
    'AD_DONE',
    ['2026-07-15', '2026-08-14'],
    'o_ad_job',
    'o_b2b',
    true,
    'o_card',
  ],
  [
    4,
    '와디즈',
    '채용 연계 프로그램',
    4_500_000,
    'IN_PROGRESS',
    ['2026-09-01', '2026-11-30'],
    'o_hire',
    'o_b2b',
    false,
    'o_planned',
  ],
  [
    7,
    '(주)롯데컬처웍스',
    '하반기 공채 홍보',
    2_200_000,
    'DONE',
    ['2026-08-01', '2026-08-31'],
    'o_ad_job',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    7,
    '(주)롯데컬처웍스',
    '인턴 모집 광고',
    800_000,
    'DISCUSSING',
    ['2026-12-01', '2026-12-20'],
    'o_ad_job',
    'o_b2b',
    false,
    null,
  ],
  [
    9,
    '에듀월드',
    '취업 교육 위탁 1차',
    6_000_000,
    'DONE',
    ['2026-06-15', '2026-08-15'],
    'o_edu',
    'o_b2b',
    true,
    'o_issued',
  ],
  [
    9,
    '에듀월드',
    '취업 교육 위탁 2차',
    6_000_000,
    'IN_PROGRESS',
    ['2026-10-01', '2026-12-15'],
    'o_edu',
    'o_b2b',
    false,
    'o_planned',
  ],
  [
    9,
    '에듀월드',
    '수료생 채용 연계',
    1_800_000,
    'NOT_STARTED',
    ['2026-12-10', '2026-12-31'],
    'o_hire',
    'o_b2b',
    false,
    null,
  ],
  [
    11,
    '코드브릿지',
    '개발 부트캠프 광고 대행',
    2_500_000,
    'AD_DONE',
    ['2026-09-10', '2026-10-10'],
    'o_ad_edu',
    'o_b2b',
    true,
    'o_card',
  ],
  [
    11,
    '코드브릿지',
    '겨울 특강 홍보',
    900_000,
    'DROP',
    ['2026-11-01', '2026-11-30'],
    'o_ad',
    'o_b2b',
    false,
    null,
  ],
  [
    12,
    '스텝업아카데미',
    '자소서 특강',
    300_000,
    'DONE',
    ['2026-07-20', '2026-07-20'],
    'o_edu',
    'o_b2u',
    true,
    'o_card',
  ],
  [
    12,
    '스텝업아카데미',
    '면접 코칭 패키지',
    1_100_000,
    'REPORT_DONE',
    ['2026-10-05', '2026-10-25'],
    'o_edu',
    'o_b2u',
    true,
    'o_issued',
  ],
  [
    13,
    '한빛러닝랩',
    '러닝랩 광고 대행',
    1_700_000,
    'FAIL',
    ['2026-08-20', '2026-09-20'],
    'o_ad',
    'o_b2b',
    false,
    null,
  ],
  [
    13,
    '한빛러닝랩',
    '연말 채용 박람회 홍보',
    2_000_000,
    'DISCUSSING',
    null,
    'o_ad',
    'o_b2b',
    false,
    null,
  ],
  [
    1,
    '롯데컬처웍스',
    '인재 추천 수수료',
    3_500_000,
    'IN_PROGRESS',
    ['2026-11-01', '2026-12-31'],
    'o_hire',
    'o_b2b',
    false,
    'o_planned',
  ],
];

function manualSeed(firstId: number): StoredContract[] {
  return MANUAL_ROWS.map(
    (
      [salesLeadId, companyName, title, amount, legacy, period, type, segment, paid, invoice],
      index,
    ) => {
      const time = `2026-${String(6 + (index % 6)).padStart(2, '0')}-0${1 + (index % 9)}T10:00:00`;
      const { status, option } = LEGACY_DEAL_STATUS[legacy]!;
      return {
        id: firstId + index,
        source: 'MANUAL',
        status,
        promotionTarget: null,
        companyName,
        recruitmentTitle: title,
        categories: [],
        ...(amount === null ? {} : { paymentAmount: amount }),
        salesLeadId,
        periodStartDate: period?.[0] ?? null,
        periodEndDate: period?.[1] ?? null,
        memo: null,
        legacyId: `deal-${String(index + 1).padStart(3, '0')}`,
        customFields: {
          [REVENUE_PROPERTY.type]: type,
          [REVENUE_PROPERTY.segment]: segment,
          [REVENUE_PROPERTY.paid]: paid,
          ...(invoice ? { [REVENUE_PROPERTY.invoice]: invoice } : {}),
          [REVENUE_PROPERTY.detailStatus]: option,
        },
        registeredAt: time,
        updatedAt: time,
        products: [],
      };
    },
  );
}

export function contractSeed(): StoredContract[] {
  return [...CONTRACT_SEED, ...manualSeed(CONTRACT_SEED.length + 1)].map((contract) => ({
    ...contract,
    categories: [...contract.categories],
    ...(contract.customFields ? { customFields: { ...contract.customFields } } : {}),
    products: contract.products.map((product) => ({ ...product })),
  }));
}

/** 목록 한 줄. 상세에서 신청서 칸과 계약 상품을 뺀 것이다. */
export function toContractSummary({
  id,
  source,
  status,
  promotionTarget,
  targetId,
  companyName,
  recruitmentTitle,
  recruitmentDeadline,
  categories,
  paymentAmount,
  registeredAt,
  updatedAt,
}: StoredContract): ContractSummary {
  return {
    id,
    source,
    status,
    promotionTarget,
    targetId,
    companyName,
    recruitmentTitle,
    recruitmentDeadline,
    categories,
    paymentAmount,
    registeredAt,
    updatedAt,
  };
}
