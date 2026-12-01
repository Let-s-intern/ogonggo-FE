/** 상세 왼쪽 열의 두 탭. `JobDetailTabs` 가 다시 내보낸다(화면 파일을 끌어오지 않고 테스트하려고 여기 둔다). */
export type JobDetailTab = 'analysis' | 'original';

/**
 * 공고 상세 탭의 순서·기본 탭·주소 `?tab=` 규칙(2026-12-01 PRD F5 "원문 우선보기").
 *
 * 화면(`JobDetailTabs`)과 떼어 둔 이유: 규칙이 "저장값 × 주소" 조합이라 경우가 여럿이고, 순수 함수로 두어야
 * `node --test` 로 확인할 수 있다(`tabOrder.test.ts`).
 *
 * `originalFirst` 는 사용자가 켠 `원문 우선보기` 스위치 값이다(`model/useOriginalFirst.ts`). 꺼짐이 기본이고 그때는
 * 이 기능 전과 똑같이 동작한다.
 */

export const TAB_PARAM = 'tab';

const ANALYSIS = { value: 'analysis', label: '공고 분석' } as const;
const ORIGINAL = { value: 'original', label: '공고 원문' } as const;

export interface TabItem {
  value: JobDetailTab;
  label: string;
}

/** 탭 줄에 놓이는 순서. 원문 우선이면 `공고 원문` 이 왼쪽(첫 번째)이다. */
export function orderedTabs(originalFirst: boolean): readonly TabItem[] {
  return originalFirst ? [ORIGINAL, ANALYSIS] : [ANALYSIS, ORIGINAL];
}

/** 주소에 `?tab=` 가 없을 때 열리는 탭 = 탭 줄의 첫 탭. */
export function defaultTab(originalFirst: boolean): JobDetailTab {
  return originalFirst ? 'original' : 'analysis';
}

/**
 * 지금 보일 탭. 주소의 `?tab=original`·`?tab=analysis` 가 저장값보다 우선한다 — 공유받은 링크나 뒤로 가기가
 * 받는 사람의 스위치 값에 따라 다른 탭을 열면 안 되기 때문이다. 모르는 값이나 없으면 저장값에 따른 기본 탭이다.
 */
export function resolveTab(param: string | null, originalFirst: boolean): JobDetailTab {
  if (param === 'original' || param === 'analysis') {
    return param;
  }
  return defaultTab(originalFirst);
}

/**
 * 탭을 `next` 로 바꿀 때 주소에 둘 `?tab=` 값. 그 사용자의 기본 탭이면 `null`(파라미터를 지운다)이라 평소 주소가
 * 깔끔하게 남는다. 기본이 아니면 값을 넣어 새로고침·공유해도 같은 탭이 열린다.
 *
 * 스위치가 꺼진 사용자는 전과 같다 — 원문이면 `?tab=original`, 분석이면 파라미터 없음. 그래서 이미 퍼진
 * `?tab=original` 링크도 그대로 동작한다.
 */
export function tabParamFor(next: JobDetailTab, originalFirst: boolean): JobDetailTab | null {
  return next === defaultTab(originalFirst) ? null : next;
}
