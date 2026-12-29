import type { CompanyActivityFormValues } from './values';

const isPositiveInteger = (value: string) => /^[1-9]\d*$/.test(value.trim());
const isHttpUrl = (value: string) => /^https?:\/\/\S+$/.test(value.trim());

/** 저장에 필요한 값이 다 있는지 본다. 모자라면 첫 한 줄을 돌려준다(`docs/activities-api-spec.md` 5장의 검증). */
export function validateActivity(values: CompanyActivityFormValues): string | null {
  const contest = values.type === 'CONTEST';
  if (!values.companyName.trim()) {
    return '주최사 이름을 입력해 주세요.';
  }
  if (!values.title.trim()) {
    return '제목을 입력해 주세요.';
  }
  if (values.fields.length === 0) {
    return '분야를 하나 이상 골라 주세요.';
  }
  if (
    !contest &&
    values.activityStartDate &&
    values.activityEndDate &&
    values.activityEndDate < values.activityStartDate
  ) {
    return '활동 종료일은 시작일과 같거나 그 뒤여야 합니다.';
  }
  if (!contest && values.capacity && !isPositiveInteger(values.capacity)) {
    return '모집 인원은 1 이상의 숫자로 입력해 주세요.';
  }
  if (contest && values.prizeAmount && !isPositiveInteger(values.prizeAmount)) {
    return '총상금은 1원 이상의 숫자로 입력해 주세요.';
  }
  if (values.homepageUrl.trim() && !isHttpUrl(values.homepageUrl)) {
    return '홈페이지 주소는 https:// 로 시작하게 입력해 주세요.';
  }
  if (!values.representativeImageUrl) {
    return '대표 이미지를 올려 주세요.';
  }
  if (!values.content.trim()) {
    return '상세 내용을 입력해 주세요.';
  }
  if (!values.alwaysOpen && !values.recruitmentEndAt) {
    return '접수 마감일을 입력하거나 상시 모집을 선택해 주세요.';
  }
  if (
    !values.alwaysOpen &&
    values.recruitmentStartAt &&
    values.recruitmentEndAt < values.recruitmentStartAt
  ) {
    return '접수 마감일은 시작일과 같거나 그 뒤여야 합니다.';
  }
  if (values.applicationMethod === 'EXTERNAL_PAGE' && !isHttpUrl(values.applicationUrl)) {
    return '접수 페이지 주소를 https:// 로 시작하게 입력해 주세요.';
  }
  if (
    values.applicationMethod === 'EMAIL' &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.managerEmail.trim())
  ) {
    return '접수받을 이메일을 입력해 주세요.';
  }
  if (!values.agreedToPolicy) {
    return '정보 제공 및 운영 정책에 동의해 주세요.';
  }
  return null;
}
