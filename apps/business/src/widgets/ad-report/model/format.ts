import { enumLabel } from '@ogonggo/api';
import type { ReportableProduct } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** 오늘(브라우저 시간대). 리포트 날짜는 KST 이고 이 화면을 여는 사람도 KST 라 그대로 쓴다. */
export function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `2026-11-05` → `11.05`. */
export const shortDate = (ymd: string) => `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`;

/** `2026-11-05` → `2026.11.05`. */
export const dotDate = (ymd: string) => ymd.replaceAll('-', '.');

/**
 * 날짜 범위를 `2026.11.17 ~ 12.16` 으로. 끝이 시작과 같은 해면 연도를 줄인다. 한쪽이 없으면 그 자리는 `-` 이고 둘 다
 * 없으면 `-` 하나다.
 */
export function formatPeriod(start: string | null, end: string | null): string {
  if (start == null && end == null) return '-';
  const from = start == null ? '-' : dotDate(start);
  const to =
    end == null ? '-' : start?.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : dotDate(end);
  return `${from} ~ ${to}`;
}

/**
 * 01 성과 표의 각 열이 센 기간. 공고 전체는 리포트 기간 전체, 광고 구좌는 그중 상품 기간 안의 날이다(BE LC-3719). 리포트
 * 기간이 상품 기간과 겹치지 않으면 광고 구좌는 `광고 기간 밖`이다.
 */
export function countedPeriods(
  from: string,
  to: string,
  productStart: string,
  productEnd: string,
): { total: string; slot: string } {
  const slotStart = productStart > from ? productStart : from;
  const slotEnd = productEnd < to ? productEnd : to;
  return {
    total: formatPeriod(from, to),
    slot: slotStart > slotEnd ? '광고 기간 밖' : formatPeriod(slotStart, slotEnd),
  };
}

export const formatCount = (value: number) => value.toLocaleString('ko-KR');

/** 0~1 비율을 `2.4%` 로. 분모가 0 이라 null 이면 `-`. */
export const formatRate = (value: number | null) =>
  value == null ? '-' : `${(value * 100).toFixed(1)}%`;

export const formatPercent = (value: number | null) =>
  value == null ? '-' : `${value.toFixed(1)}%`;

/** 초를 `41초`, `1분 5초` 로. */
export function formatSeconds(value: number | null): string {
  if (value == null) return '-';
  const total = Math.round(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes}분 ${seconds}초` : `${seconds}초`;
}

export function positionLabel(position: string): string {
  return enumLabel('AdvertisementProductPosition', position);
}

export type ProductProgress = 'NO_PERIOD' | 'SCHEDULED' | 'RUNNING' | 'ENDED';

/** 상품의 진행 상태. 날짜 문자열은 같은 모양이라 글자로 비교한다. */
export function productProgress(product: ReportableProduct, today = todayYmd()): ProductProgress {
  if (!product.startDate || !product.endDate) return 'NO_PERIOD';
  if (today < product.startDate) return 'SCHEDULED';
  if (today > product.endDate) return 'ENDED';
  return 'RUNNING';
}

export const PROGRESS_LABELS: Record<ProductProgress, string> = {
  NO_PERIOD: '기간 미정',
  SCHEDULED: '시작 전',
  RUNNING: '진행 중',
  ENDED: '종료',
};

/** 운영자가 이 상품의 비즈니스 리포트를 껐는지(LC-3692). 이 상품은 리포트 보기 진입점과 안내 문구를 그리지 않는다. */
export function isHiddenByAdmin(product: ReportableProduct): boolean {
  return product.reportUnavailableReason === 'HIDDEN_BY_ADMIN';
}

/**
 * 리포트를 열 수 있는지. 응답의 `reportAvailable` 을 먼저 믿고, 그 칸이 없는 응답(백엔드 배포 전)이면 기간이 있는지로
 * 가늠한다. 시작 전인 상품은 볼 숫자가 없어 열지 않는다.
 */
export function unavailableReason(
  product: ReportableProduct,
): 'NO_PERIOD' | 'NOT_EXPOSABLE' | 'SCHEDULED' | null {
  if (product.reportAvailable === false) {
    const reason = product.reportUnavailableReason;
    // 운영자가 끈 상품은 안내 문구를 그리지 않으므로 이유를 돌려주지 않는다. 호출하는 쪽이 먼저 isHiddenByAdmin 으로 거른다.
    if (reason === 'HIDDEN_BY_ADMIN') return null;
    return reason ?? 'NOT_EXPOSABLE';
  }
  const progress = productProgress(product);
  if (progress === 'NO_PERIOD') return 'NO_PERIOD';
  if (progress === 'SCHEDULED') return 'SCHEDULED';
  return null;
}

export const UNAVAILABLE_MESSAGES: Record<'NO_PERIOD' | 'NOT_EXPOSABLE' | 'SCHEDULED', string> = {
  NO_PERIOD: '게시 기간이 정해지면 이 상품의 리포트를 볼 수 있어요.',
  NOT_EXPOSABLE:
    '카카오톡·인스타그램처럼 오늘의 공고 밖에서 나가는 상품은 숫자를 모으지 않아 리포트가 없어요.',
  SCHEDULED: '게시가 시작되면 이 상품의 리포트를 볼 수 있어요.',
};
