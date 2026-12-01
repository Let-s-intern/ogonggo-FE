'use client';

import { useFeatureFlag } from '@/shared/api/useFeatureFlag';
import { jobCardEducationLabel } from '../model/education-card-label';
import type { JobEducationLevel } from '../model/types';

/**
 * 목록 카드 학력 표기를 켜고 끄는 기능 플래그 key(2026-12-01 PRD F2). 어드민 `Feature Flag` 화면의 `공고 목록·카드`
 * 그룹에서 바꾼다. 행은 `ogonggo-BE/docs/schema/2026-12-01-job-card-education-level-flag.sql` 이 꺼진 채로 넣는다.
 */
export const JOB_CARD_EDUCATION_LEVEL_FLAG = 'job_card_education_level';

interface JobEducationSegmentProps {
  educationLevel: JobEducationLevel | undefined;
  /** 앞에 다른 메타(고용형태·직무·경력)가 있어 ` · ` 구분자를 붙여야 하는지. */
  withSeparator: boolean;
}

/**
 * 카드 메타 줄(`고용형태 · 직무 · 경력`) 끝의 ` · 학력` 한 조각.
 *
 * 따로 떼어 클라이언트 컴포넌트로 둔 이유: `JobCard` 는 서버 컴포넌트(`widgets/job-list/ui/JobList.tsx`)에서도
 * 그려져 훅을 직접 부를 수 없다. 플래그를 읽는 이 조각만 클라이언트에서 돈다.
 *
 * 아무것도 그리지 않는 경우(= 지금 화면과 같다)
 * - 플래그가 꺼짐, 아직 읽는 중, 읽기 실패, 목록에 key 가 없음 — `useFeatureFlag` 가 모두 꺼짐으로 준다.
 *   그래서 서버 렌더·첫 렌더는 늘 학력이 없고, 켜져 있으면 하이드레이션 뒤 붙는다. 한 줄 안 글자라 카드 높이는 그대로다.
 * - 카드에 표기하지 않는 학력(고졸 등, `education-card-label.ts`) — 구분자까지 통째로 뺀다.
 */
export function JobEducationSegment({ educationLevel, withSeparator }: JobEducationSegmentProps) {
  const enabled = useFeatureFlag(JOB_CARD_EDUCATION_LEVEL_FLAG);
  const label = jobCardEducationLabel(educationLevel);
  if (!enabled || !label) {
    return null;
  }
  return (
    <>
      {withSeparator ? ' · ' : null}
      {label}
    </>
  );
}
