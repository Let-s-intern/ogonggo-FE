import type {
  AdminSalesDealContractProductResponse,
  AdminSalesDealContractResponse,
  AdminSalesDealImportResponse,
  AdminSalesDealLeadResponse,
  AdminSalesDealOptionsResponse,
  AdminSalesDealResponse,
  AdminSalesDealStageResponse,
  AdminSalesLeadManagerResponse,
  CreateAdminSalesDealRequest,
  UpdateAdminSalesDealRequest,
} from '@ogonggo/api/src/admin';
import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 세일즈 딜(PRD `prd-sales-deal.md`, 백엔드 LC-3721). 리드·고객사 행 하나에 딜이 여럿 붙는다. 딜은 세일즈가 시도하는 건이고
 * 금액·결제·기간은 딜에 연결한 광고 계약이 가진다(PRD `prd-sales-deal-contract-split.md`, LC-3740). 모양은 생성 타입에서
 * 끌어낸다.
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
 * 세일즈 대시보드의 딜 단계 8개이고 50개까지다. `excludeFromUnpaid` 는 서버에 남은 칸이지만 미결제가 계약 기준으로 바뀌어
 * 화면은 읽지 않고, 저장할 때 받은 값을 그대로 돌려보낸다.
 */
export type SalesDealStageOption = AdminSalesDealStageResponse;

export type SalesDealOptions = AdminSalesDealOptionsResponse;

export const EMPTY_DEAL_OPTIONS: SalesDealOptions = { stages: [] };

/** 단계 이름. 지운 단계를 가리키면 id 를 그대로 보인다. */
export const stageName = (options: SalesDealOptions, stageId: string) =>
  options.stages.find((option) => option.id === stageId)?.name ?? stageId;

/** 계약에 붙인 광고 상품. 노출 기간을 정하지 않은 상품은 시작일·종료일이 `null` 이다. */
export type SalesDealContractProduct = WithNull<AdminSalesDealContractProductResponse>;

/**
 * 딜에 연결한 광고 계약의 요약. 금액(`paymentAmount`)이 없으면 `null` 이다. 매출·미결제는 이 계약으로 센다
 * (`model/aggregate.ts`).
 */
export type SalesDealContract = Omit<
  WithNull<NonNullable<AdminSalesDealContractResponse>>,
  'products'
> & {
  products: SalesDealContractProduct[];
};

export type SalesDealPerson = WithNull<AdminSalesLeadManagerResponse>;

/**
 * 목록 한 줄. 없는 값은 `null` 이다. `salesLead` 는 붙은 리드·고객사 행의 요약이고 딜 표의 리드 칸과 리드 롤업 칸(기본으로 숨김)이
 * 읽는다. `salesLead.stage` 는 서버 모양이라 남지만 화면은 쓰지 않는다(단계는 딜에 있다, PRD `prd-sales-deal-board.md`).
 * `createdAt` 은 초 아래 자리가 붙을 수 있다.
 */
export type SalesDeal = Omit<
  WithNull<AdminSalesDealResponse>,
  'salesLead' | 'manager' | 'customFields' | 'advertisementContract'
> & {
  salesLead: Omit<WithNull<AdminSalesDealLeadResponse>, 'manager' | 'customFields'> & {
    manager: SalesDealPerson | null;
    /** 세일즈 보드 목록 표의 사용자 정의 값. 키는 그 표 문서의 속성 id 다. */
    customFields: CustomFields;
  };
  /** 딜 담당자(관리자 회원). */
  manager: SalesDealPerson | null;
  customFields: CustomFields;
  /** 연결한 광고 계약. 없으면 `null` 이다. */
  advertisementContract: SalesDealContract | null;
};

/** 고정 칸 고치기(`PATCH /{id}`). 보낸 칸만 바뀌고 `null` 은 비운다(이름·리드·단계는 비울 수 없다). */
export type SalesDealFields = Omit<
  OrNull<UpdateAdminSalesDealRequest>,
  'name' | 'salesLeadId' | 'stageId'
> &
  Pick<UpdateAdminSalesDealRequest, 'name' | 'salesLeadId' | 'stageId'>;

/** 만들기(`POST`, 201). 리드·이름이 필수이고 단계가 없으면 첫 단계다. */
export type CreateSalesDealRequest = Omit<SalesDealFields, 'name' | 'salesLeadId'> &
  Pick<CreateAdminSalesDealRequest, 'name' | 'salesLeadId'> & { customFields?: CustomFields };

/** 가져오기 한 행(`POST /sales-deals/imports`). 만들기 본문과 같은 모양이고 없는 값은 `null` 이다. */
export type ImportSalesDealRow = Omit<
  CreateSalesDealRequest,
  'stageId' | 'memo' | 'legacyId' | 'customFields'
> & {
  stageId: string;
  memo: string | null;
  legacyId: string | null;
  customFields: CustomFields;
};

/** 가져오기 결과. 옛 딜 id 가 이미 있거나 앞 행과 겹친 행은 건너뛴다. */
export type ImportSalesDealsResult = AdminSalesDealImportResponse;

/** 딜 금액. 연결한 계약의 결제 금액이고, 계약이 없거나 금액이 없으면 `null` 이다. */
export const dealAmount = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  deal.advertisementContract?.paymentAmount ?? null;

/** 매출 날짜(그 달이 매출 월). 연결한 계약의 결제일이고, 없으면 `null` 이라 월별·기간에서 빠진다. */
export const revenueDate = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  deal.advertisementContract?.paidDate ?? null;

export const revenueMonth = (deal: Pick<SalesDeal, 'advertisementContract'>) =>
  revenueDate(deal)?.slice(0, 7) ?? null;
