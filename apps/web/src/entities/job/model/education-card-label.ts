import type { JobEducationLevel } from './types';

/**
 * 공고 목록 카드 메타 줄 끝에 붙는 학력 표기(2026-12-01 PRD F1, 사용자 확정).
 *
 * 상세 화면이 쓰는 `EDUCATION_LEVEL_LABELS`(`학력 무관`·`고등학교 졸업`·`학사` …)와 따로 둔다. 카드는 한 줄이라
 * 짧아야 하고, "이 학력 이상이면 지원 가능"이라는 뜻이 바로 읽히도록 `~ 이상` 으로 적는다.
 *
 * 고졸(`HIGH_SCHOOL`)은 일부러 맵에 넣지 않는다 — 사용자 결정으로 카드에서는 고졸 조건을 보이지 않는다.
 * 맵에 없는 값은 "표기 안 함"이라, 나중에 백엔드 enum 에 값이 늘어도 카드에 낯선 값이 새지 않고 조용히 빠진다
 * (그래서 `Record` 가 아니라 `Partial<Record>` 다).
 */
export const JOB_CARD_EDUCATION_LABELS: Partial<Record<JobEducationLevel, string>> = {
  ANY: '학력무관',
  ASSOCIATE: '전문학사 이상',
  BACHELOR: '학사 이상',
  MASTER: '석사 이상',
  DOCTORATE: '박사 이상',
};

/** 카드에 쓸 학력 문구. 표기하지 않는 값(고졸, 모르는 값)이면 `undefined` 다 — 호출부는 구분자 `·` 까지 함께 뺀다. */
export function jobCardEducationLabel(level: JobEducationLevel | undefined): string | undefined {
  return level ? JOB_CARD_EDUCATION_LABELS[level] : undefined;
}
