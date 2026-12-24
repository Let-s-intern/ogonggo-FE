import { withKstOffset } from '../../../shared/lib/kstDateTime';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 한국 날짜로 며칠째인지. 같은 값이면 한국에서 같은 날이다. */
const kstDay = (time: number) => Math.floor((time + KST_OFFSET_MS) / DAY_MS);

/**
 * `NEW` 배지를 보일지. 2026-11-04 에 UI/UX 가 바뀔 수 있어 숨겼다가, 2026-11-05 새 시안(주황 `N`)으로 다시 보인다.
 * 다시 숨길 때는 `false` 로만 바꾼다.
 */
const SHOW_NEW_BADGE = true;

/**
 * 한국 날짜로 오늘 등록된 공고인지. 자정이 지나면 뗀다. 등록 24시간 안으로 보던 때는 어제 공고에도 붙어 있어
 * 오늘 올라온 공고를 가릴 수 없었다(2026-12-24 마케팅 요청).
 *
 * 등록 시각(`registeredAt`)은 사용자 공고 응답의 필수 칸이다. 칸이 없으면 `NEW` 를 달지 않는다. 백엔드 시각은 시간대가 없는 한국 시간이라 서버(UTC)에서 그려도 어긋나지 않게 `+09:00` 으로 읽는다.
 */
export function isNewJob(registeredAt: string | undefined, now: number = Date.now()): boolean {
  if (!SHOW_NEW_BADGE || !registeredAt) {
    return false;
  }
  const time = Date.parse(withKstOffset(registeredAt)!);
  return !Number.isNaN(time) && kstDay(time) === kstDay(now);
}
