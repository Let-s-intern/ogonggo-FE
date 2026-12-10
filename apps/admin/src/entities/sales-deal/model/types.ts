import type {
  AdminSalesDealImportResponse,
  AdminSalesDealLeadResponse,
  AdminSalesDealOptionsResponse,
  AdminSalesDealPaymentResponse,
  AdminSalesDealResponse,
  AdminSalesDealStageResponse,
  AdminSalesLeadManagerResponse,
  CreateAdminSalesDealRequest,
  UpdateAdminSalesDealPaymentRequest,
  UpdateAdminSalesDealRequest,
} from '@ogonggo/api/src/admin';
import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 세일즈 딜(PRD `prd-sales-deal.md`, 백엔드 LC-3721). 리드·고객사 행 하나에 딜이 여럿 붙고, 딜 하나에 결제 하나가 있다. 모양은
 * 생성 타입에서 끌어낸다.
 *
 * 생성 타입은 선택 칸을 `?:`(`undefined`)로만 적지만 서버는 없는 값을 `null` 로 주고, 고치기·가져오기에서 `null` 을 비우기로
 * 받는다. 그래서 화면 타입은 선택 칸을 `null` 로 바꿔 적는다(`WithNull`, `OrNull`). 사용자 속성 값(`customFields`)은 생성
 * 타입이 객체로만 적어 표 문서의 값 모양(`CustomFields`)으로 둔다(`entities/sales-table` 과 같다).
 */

/** 응답의 선택 칸(`?:`)을 서버가 실제로 주는 `null` 로 바꾼다. */
type WithNull<T> = {
  [K in keyof T]-?: undefined extends T[K] ? Exclude<T[K], undefined> | null : T[K];
};

/** 요청의 선택 칸에 `null`(비우기)을 더한다. 보내지 않은 칸은 그대로다. */
type OrNull<T> = { [K in keyof T]: T[K] | null };

/**
 * 딜 단계 선택지. 운영자가 더하고 이름을 바꾸고 지운다(`GET·PUT /sales-deals/options`). 딜에는 id 가 저장된다. 시작 값은 옛
 * 세일즈 대시보드의 딜 단계 8개이고, `excludeFromUnpaid` 는 미결제 금액에서 뺄지다(처음에는 Drop·Fail 만). 50개까지다.
 */
export type SalesDealStageOption = AdminSalesDealStageResponse;

export type SalesDealOptions = AdminSalesDealOptionsResponse;

export const EMPTY_DEAL_OPTIONS: SalesDealOptions = { stages: [] };

/** 단계 이름. 지운 단계를 가리키면 id 를 그대로 보인다. */
export const stageName = (options: SalesDealOptions, stageId: string) =>
  options.stages.find((option) => option.id === stageId)?.name ?? stageId;

/** 미결제 금액에서 빼는 단계인지. 모르는 단계는 빼지 않는다. */
export const isExcludedFromUnpaid = (options: SalesDealOptions, stageId: string) =>
  options.stages.find((option) => option.id === stageId)?.excludeFromUnpaid ?? false;

/** 결제. 금액이 없으면 `null` 이고 합계에는 0원으로 든다. 결제 완료인 딜의 금액이 매출이다. */
export type SalesDealPayment = WithNull<AdminSalesDealPaymentResponse>;

export type SalesDealPerson = WithNull<AdminSalesLeadManagerResponse>;

/**
 * 목록 한 줄. 없는 값은 `null` 이다. `salesLead` 는 붙은 리드·고객사 행의 요약이고 딜 표의 리드 칸과 리드 롤업 칸(기본으로 숨김)이
 * 읽는다. `salesLead.stage` 는 서버 모양이라 남지만 화면은 쓰지 않는다(단계는 딜에 있다, PRD `prd-sales-deal-board.md`).
 * `createdAt` 은 초 아래 자리가 붙을 수 있다.
 */
export type SalesDeal = Omit<
  WithNull<AdminSalesDealResponse>,
  'salesLead' | 'manager' | 'payment' | 'customFields'
> & {
  salesLead: Omit<WithNull<AdminSalesDealLeadResponse>, 'manager' | 'customFields'> & {
    manager: SalesDealPerson | null;
    /** 세일즈 보드 목록 표의 사용자 정의 값. 키는 그 표 문서의 속성 id 다. */
    customFields: CustomFields;
  };
  /** 딜 담당자(관리자 회원). */
  manager: SalesDealPerson | null;
  payment: SalesDealPayment;
  customFields: CustomFields;
};

/**
 * 고정 칸 고치기(`PATCH /{id}`). 보낸 칸만 바뀌고 `null` 은 비운다(이름·리드·단계는 비울 수 없다). `payment` 도 보낸 칸만
 * 합친다.
 */
export type SalesDealFields = Omit<
  OrNull<UpdateAdminSalesDealRequest>,
  'name' | 'salesLeadId' | 'stageId' | 'payment'
> &
  Pick<UpdateAdminSalesDealRequest, 'name' | 'salesLeadId' | 'stageId'> & {
    payment?: Omit<OrNull<UpdateAdminSalesDealPaymentRequest>, 'paid'> &
      Pick<UpdateAdminSalesDealPaymentRequest, 'paid'>;
  };

/** 만들기(`POST`, 201). 리드·이름이 필수이고 단계가 없으면 첫 단계다. */
export type CreateSalesDealRequest = Omit<SalesDealFields, 'name' | 'salesLeadId'> &
  Pick<CreateAdminSalesDealRequest, 'name' | 'salesLeadId'> & { customFields?: CustomFields };

/** 가져오기 한 행(`POST /sales-deals/imports`). 만들기 본문과 같은 모양이고 없는 값은 `null` 이다. */
export type ImportSalesDealRow = Omit<
  CreateSalesDealRequest,
  'stageId' | 'periodStartDate' | 'periodEndDate' | 'memo' | 'legacyId' | 'payment' | 'customFields'
> & {
  stageId: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  payment: SalesDealPayment;
  customFields: CustomFields;
};

/** 가져오기 결과. 옛 딜 id 가 이미 있거나 앞 행과 겹친 행은 건너뛴다. */
export type ImportSalesDealsResult = AdminSalesDealImportResponse;

/** 매출 날짜(그 달이 매출 월). 결제일, 없으면 기간 시작일이다. 둘 다 없으면 `null` 이라 월별·기간에서 빠진다. */
export const revenueDate = (deal: Pick<SalesDeal, 'payment' | 'periodStartDate'>) =>
  deal.payment.paidDate ?? deal.periodStartDate;

export const revenueMonth = (deal: Pick<SalesDeal, 'payment' | 'periodStartDate'>) =>
  revenueDate(deal)?.slice(0, 7) ?? null;
