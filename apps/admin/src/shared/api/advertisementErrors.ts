import { HttpError } from '@ogonggo/api';
import { serverErrorMessage } from './authErrorMessages';

/**
 * 광고 상품·노출·계약 API 의 오류 코드별 화면 문구(BE `AdvertisementProductErrorCode`·`AdvertisementExposureErrorCode`·
 * `AdvertisementContractErrorCode`, 계정 발급 `BUSINESS_ACCOUNT_*`, 딜의 계약 연결 `SalesDealErrorCode` 일부). 서버 문구는 개발자에게 하는 말이라 운영자가 무엇을 고칠지로 바꾼다.
 */
const MESSAGES: Record<string, string> = {
  ADVERTISEMENT_PRODUCT_POSITION_MISMATCH: '노출 자리를 고른 상품은 카테고리가 배너여야 해요.',
  ADVERTISEMENT_PRODUCT_NOT_FOUND: '광고 상품을 찾을 수 없어요. 이미 지운 상품일 수 있어요.',
  ADVERTISEMENT_PRODUCT_NOT_EXPOSABLE: '이 상품은 오공고 화면에 노출하지 않는 상품이에요.',
  ADVERTISEMENT_BANNER_CONTENT_REQUIRED: '배너 이름, 이미지, 링크를 모두 채워 주세요.',
  ADVERTISEMENT_EXPOSURE_PERIOD_INVALID:
    '노출 기간은 시작과 끝을 함께 넣거나 둘 다 비워 주세요. 시작이 끝보다 앞서야 해요.',
  ADVERTISEMENT_JOB_POSTING_TARGET_REQUIRED: '광고 공고는 띄울 공고를 골라야 해요.',
  ADVERTISEMENT_EXPOSURE_TARGET_DUPLICATED:
    '이 자리에 노출 중이거나 노출 예정인 같은 공고의 광고가 있어요. 광고 공고 세팅에서 그 광고를 끄거나 지운 뒤 다시 해 주세요.',
  ADVERTISEMENT_EXPOSURE_TARGET_NOT_FOUND: '광고할 공고를 찾을 수 없어요. 지워졌을 수 있어요.',
  ADVERTISEMENT_EXPOSURE_NOT_FOUND: '배너를 찾을 수 없어요. 다른 사람이 지웠을 수 있어요.',
  ADVERTISEMENT_CONTRACT_NOT_FOUND: '광고 계약을 찾을 수 없어요.',
  ADVERTISEMENT_CONTRACT_PRODUCT_NOT_FOUND:
    '계약에 붙인 상품을 찾을 수 없어요. 이미 뺐을 수 있어요.',
  ADVERTISEMENT_CONTRACT_PRODUCT_PERIOD_INVALID:
    '게시 시작일은 종료일과 같거나 앞서야 해요. 기간이 없는 상품은 종료일만 바꿀 수 없어요.',
  ADVERTISEMENT_CONTRACT_FOLLOWS_REVIEW:
    '비즈니스 공고 계약은 공고 검수 결과를 따라가서 상태를 바꿀 수 없어요.',
  ADVERTISEMENT_CONTRACT_TARGET_DUPLICATED: '이미 이 계약에 연결한 공고예요.',
  JOB_NOT_FOUND: '공고를 찾을 수 없어요. 지워졌을 수 있어요.',
  BOOTCAMP_NOT_FOUND: '부트캠프를 찾을 수 없어요. 지워졌을 수 있어요.',
  REPORT_NOT_AVAILABLE: '기간이 없거나 오공고 화면에 노출하지 않는 상품이라 리포트가 없어요.',
  REPORT_PERIOD_INVALID: '조회 기간은 집계 기간 안에서, 시작일이 종료일보다 앞서게 골라 주세요.',
  REPORT_AGGREGATION_PERIOD_INVALID:
    '집계 시작일과 종료일을 함께 넣고, 시작일이 종료일과 같거나 앞서게 골라 주세요.',
  ADVERTISEMENT_CONTRACT_TARGET_FIXED: '공고 등록 계약의 공고는 광고할 공고에서 뺄 수 없어요.',
  ADVERTISEMENT_CONTRACT_LINKED_TO_OTHER_DEAL:
    '다른 딜에 연결된 계약이에요. 그 딜에서 연결을 해제한 뒤 다시 연결해 주세요.',
  SALES_DEAL_ADVERTISEMENT_CONTRACT_ALREADY_LINKED:
    '이 딜에는 이미 광고 계약이 연결되어 있어요. 연결을 해제한 뒤 다시 해 주세요.',
  BUSINESS_ACCOUNT_NOT_ISSUABLE:
    '이미 회원이 붙은 신청이거나 비즈니스 공고 계약이라 계정을 발급할 수 없어요.',
  BUSINESS_ACCOUNT_MEMBER_NOT_ACTIVE:
    '이 이메일의 비즈니스 회원이 정지되었거나 탈퇴했어요. 회원 관리에서 상태를 확인해 주세요.',
};

/** 백엔드 JSON 오류 본문의 `code`. 본문이 그 모양이 아니면 없다. */
export function errorCode(error: unknown): string | undefined {
  if (!(error instanceof HttpError)) return undefined;
  try {
    const parsed: unknown = JSON.parse(error.body);
    if (parsed && typeof parsed === 'object' && 'code' in parsed) {
      return typeof parsed.code === 'string' ? parsed.code : undefined;
    }
  } catch {
    // JSON 이 아닌 본문이다.
  }
  return undefined;
}

/** 아는 코드면 화면 문구, 아니면 서버 문구, 그것도 없으면 `fallback`. */
export function advertisementErrorMessage(error: unknown, fallback: string): string {
  const code = errorCode(error);
  return (code && MESSAGES[code]) ?? serverErrorMessage(error) ?? fallback;
}
