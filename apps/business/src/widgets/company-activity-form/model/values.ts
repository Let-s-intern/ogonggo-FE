import type {
  ActivityApplicationMethod,
  ActivityType,
  CompanyActivityDetailResponse,
  CompanyActivityRequest,
} from '@ogonggo/api';
import { toDateInputValue, toEndDateTime, toStartDateTime } from '@/shared/lib/formDateTime';
import { htmlToText, textToHtml } from './content';

/**
 * 대외활동·공모전 폼이 들고 있는 값. 요청(`CompanyActivityRequest`)과 한 칸씩 짝이 맞고, 숫자와 드롭다운은 고르기 전에 빈
 * 문자열이다. 종류에 없는 칸(공모전의 지역·활동 기간·모집 인원, 대외활동의 상금)은 저장할 때 뺀다.
 */
export interface CompanyActivityFormValues {
  type: ActivityType;
  companyName: string;
  logoUrl: string;
  title: string;
  fields: string[];
  targets: string[];
  regions: string[];
  benefits: string[];
  activityStartDate: string;
  activityEndDate: string;
  capacity: string;
  /** 총상금(원). */
  prizeAmount: string;
  organizationType: string;
  homepageUrl: string;
  representativeImageUrl: string;
  content: string;
  recruitmentStartAt: string;
  recruitmentEndAt: string;
  /** 켜져 있으면 마감일 없이 저장한다. */
  alwaysOpen: boolean;
  applicationMethod: ActivityApplicationMethod;
  applicationUrl: string;
  managerEmail: string;
  /** 요청에 실리지 않는다. 등록을 막는 데만 쓴다. */
  agreedToPolicy: boolean;
}

export const EMPTY_COMPANY_ACTIVITY_VALUES: CompanyActivityFormValues = {
  type: 'ACTIVITY',
  companyName: '',
  logoUrl: '',
  title: '',
  fields: [],
  targets: [],
  regions: [],
  benefits: [],
  activityStartDate: '',
  activityEndDate: '',
  capacity: '',
  prizeAmount: '',
  organizationType: '',
  homepageUrl: '',
  representativeImageUrl: '',
  content: '',
  recruitmentStartAt: '',
  recruitmentEndAt: '',
  alwaysOpen: false,
  applicationMethod: 'EXTERNAL_PAGE',
  applicationUrl: '',
  managerEmail: '',
  agreedToPolicy: false,
};

/** 읽어 온 글을 화면 값으로. */
export function toCompanyActivityValues(
  activity: CompanyActivityDetailResponse,
): CompanyActivityFormValues {
  return {
    type: activity.type,
    companyName: activity.companyName,
    logoUrl: activity.logoUrl ?? '',
    title: activity.title,
    fields: activity.fields,
    targets: activity.targets,
    regions: activity.regions,
    benefits: activity.benefits,
    activityStartDate: activity.activityStartDate ?? '',
    activityEndDate: activity.activityEndDate ?? '',
    capacity: activity.capacity == null ? '' : String(activity.capacity),
    prizeAmount: activity.prizeAmount == null ? '' : String(activity.prizeAmount),
    organizationType: activity.organizationType ?? '',
    homepageUrl: activity.homepageUrl ?? '',
    representativeImageUrl: activity.representativeImageUrl ?? '',
    content: htmlToText(activity.content),
    recruitmentStartAt: toDateInputValue(activity.recruitmentStartAt ?? undefined),
    recruitmentEndAt: toDateInputValue(activity.recruitmentEndAt ?? undefined),
    alwaysOpen: !activity.recruitmentEndAt,
    applicationMethod: activity.applicationMethod,
    applicationUrl: activity.applicationUrl ?? '',
    managerEmail: activity.managerEmail ?? '',
    agreedToPolicy: false,
  };
}

const textOrUndefined = (value: string) => value.trim() || undefined;
const numberOrUndefined = (value: string) => (value.trim() === '' ? undefined : Number(value));

/** 화면 값을 등록·수정 요청으로. 종류와 접수 방법에 맞지 않는 칸은 보내지 않는다. */
export function toCompanyActivityRequest(
  values: CompanyActivityFormValues,
): CompanyActivityRequest {
  const contest = values.type === 'CONTEST';
  const external = values.applicationMethod === 'EXTERNAL_PAGE';
  return {
    type: values.type,
    title: values.title.trim(),
    companyName: values.companyName.trim(),
    fields: values.fields,
    targets: values.targets,
    regions: contest ? [] : values.regions,
    benefits: values.benefits,
    recruitmentStartAt: toStartDateTime(values.recruitmentStartAt),
    recruitmentEndAt: values.alwaysOpen ? undefined : toEndDateTime(values.recruitmentEndAt),
    activityStartDate: contest ? undefined : textOrUndefined(values.activityStartDate),
    activityEndDate: contest ? undefined : textOrUndefined(values.activityEndDate),
    capacity: contest ? undefined : numberOrUndefined(values.capacity),
    prizeAmount: contest ? numberOrUndefined(values.prizeAmount) : undefined,
    organizationType: textOrUndefined(values.organizationType),
    applicationMethod: values.applicationMethod,
    applicationUrl: external ? textOrUndefined(values.applicationUrl) : undefined,
    managerEmail: external ? undefined : textOrUndefined(values.managerEmail),
    homepageUrl: textOrUndefined(values.homepageUrl),
    representativeImageUrl: values.representativeImageUrl,
    logoUrl: textOrUndefined(values.logoUrl),
    content: textToHtml(values.content),
  };
}
