import type { CustomFields } from '@/entities/sales-table/model/types';

/**
 * 세일즈 딜(PRD `prd-sales-deal.md`). 리드·고객사 행 하나에 딜이 여럿 붙고, 딜 하나에 결제 하나가 있다. 백엔드가 아직 없어
 * 목(`mocks/admin/salesDeals.ts`)이 계약이고, 생성 타입이 없어 여기 손으로 적는다. 백엔드가 생기면 생성 타입으로 바꾼다.
 */

/**
 * 딜 단계 선택지. 운영자가 더하고 이름을 바꾸고 지운다(`GET·PUT /sales-deals/options`). 딜에는 id 가 저장된다. 시작 값은 옛
 * 세일즈 대시보드의 딜 단계 8개이고, `excludeFromUnpaid` 는 미결제 금액에서 뺄지다(처음에는 Drop·Fail 만).
 */
export interface SalesDealStageOption {
  id: string;
  name: string;
  excludeFromUnpaid: boolean;
}

export interface SalesDealOptions {
  stages: SalesDealStageOption[];
}

export const EMPTY_DEAL_OPTIONS: SalesDealOptions = { stages: [] };

/** 단계 이름. 지운 단계를 가리키면 id 를 그대로 보인다. */
export const stageName = (options: SalesDealOptions, stageId: string) =>
  options.stages.find((option) => option.id === stageId)?.name ?? stageId;

/** 미결제 금액에서 빼는 단계인지. 모르는 단계는 빼지 않는다. */
export const isExcludedFromUnpaid = (options: SalesDealOptions, stageId: string) =>
  options.stages.find((option) => option.id === stageId)?.excludeFromUnpaid ?? false;

export interface SalesDealPayment {
  /** 원. 없으면 `null` 이고 합계에는 0원으로 든다. */
  amount: number | null;
  /** 결제 완료. 체크된 딜의 금액이 매출이다. */
  paid: boolean;
  paidDate: string | null;
}

export interface SalesDealPerson {
  userId: number;
  name: string | null;
}

/** 목록 한 줄. 없는 값은 `null` 이다. */
export interface SalesDeal {
  id: number;
  salesLeadId: number;
  /**
   * 붙은 리드·고객사 행의 요약. 딜 표의 리드 칸과 리드 롤업 칸(기본으로 숨김)이 읽는다. `stage` 는 서버 모양이라 남지만 화면은
   * 쓰지 않는다(단계는 딜에 있다, PRD `prd-sales-deal-board.md`).
   */
  salesLead: {
    id: number;
    kind: 'LEAD' | 'CUSTOMER';
    companyName: string;
    name: string | null;
    title: string | null;
    email: string | null;
    stage: { id: number; name: string } | null;
    category: { id: number; name: string } | null;
    manager: SalesDealPerson | null;
    /** 세일즈 보드 목록 표의 사용자 정의 값. 키는 그 표 문서의 속성 id 다. */
    customFields: CustomFields;
  };
  name: string;
  stageId: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  /** 딜 담당자(관리자 회원). */
  manager: SalesDealPerson | null;
  memo: string | null;
  /** 옛 대시보드 딜 id. 옮겨 온 딜만 있다. */
  legacyId: string | null;
  payment: SalesDealPayment;
  customFields: CustomFields;
  createdAt: string;
}

/**
 * 고정 칸 고치기(`PATCH /{id}`). 보낸 칸만 바뀌고 `null` 은 비운다(이름·리드·단계는 비울 수 없다). `payment` 도 보낸 칸만
 * 합친다.
 */
export interface SalesDealFields {
  name?: string;
  salesLeadId?: number;
  stageId?: string;
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  managerUserId?: number | null;
  memo?: string | null;
  legacyId?: string | null;
  payment?: Partial<SalesDealPayment>;
}

/** 만들기(`POST`). 리드·이름이 필수이고 단계가 없으면 첫 단계다. */
export interface CreateSalesDealRequest extends Omit<SalesDealFields, 'name' | 'salesLeadId'> {
  salesLeadId: number;
  name: string;
  customFields?: CustomFields;
}

/** 가져오기 한 행(`POST /sales-deals/imports`). 없는 값은 `null` 이다. */
export interface ImportSalesDealRow {
  salesLeadId: number;
  name: string;
  stageId: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  memo: string | null;
  legacyId: string | null;
  payment: SalesDealPayment;
  customFields: CustomFields;
}

/** 가져오기 결과. 옛 딜 id 가 이미 있거나 앞 행과 겹친 행은 건너뛴다. */
export interface ImportSalesDealsResult {
  createdCount: number;
  skippedCount: number;
  skippedLegacyIds: string[];
}

/** 매출 날짜(그 달이 매출 월). 결제일, 없으면 기간 시작일이다. 둘 다 없으면 `null` 이라 월별·기간에서 빠진다. */
export const revenueDate = (deal: Pick<SalesDeal, 'payment' | 'periodStartDate'>) =>
  deal.payment.paidDate ?? deal.periodStartDate;

export const revenueMonth = (deal: Pick<SalesDeal, 'payment' | 'periodStartDate'>) =>
  revenueDate(deal)?.slice(0, 7) ?? null;
