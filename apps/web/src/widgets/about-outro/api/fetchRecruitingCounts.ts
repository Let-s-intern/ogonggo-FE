import {
  ListPublicJobsEmploymentTypeItem,
  ListPublicJobsRecruitmentStatus,
  listPublicJobs,
} from '@ogonggo/api';
import type { SuccessResponsePageResponseUserJobSummaryResponse } from '@ogonggo/api';

const HOURLY = { next: { revalidate: 3600 } };
const RECRUITING = { size: 1, recruitmentStatus: ListPublicJobsRecruitmentStatus.RECRUITING };

/** 모집 중인 채용공고 수와 그중 인턴 수. 목록을 한 건만 받아 전체 건수를 읽는다. 받지 못하면 `null` 이고 숫자 줄을 그리지 않는다. */
export async function fetchRecruitingCounts(): Promise<{ all: number; intern: number } | null> {
  try {
    const [all, intern] = (await Promise.all([
      listPublicJobs(RECRUITING, HOURLY),
      listPublicJobs(
        { ...RECRUITING, employmentType: [ListPublicJobsEmploymentTypeItem.INTERN] },
        HOURLY,
      ),
    ])) as unknown as SuccessResponsePageResponseUserJobSummaryResponse[];
    const counts = {
      all: all?.data?.pageInfo.totalElements ?? 0,
      intern: intern?.data?.pageInfo.totalElements ?? 0,
    };
    return counts.all > 0 && counts.intern > 0 ? counts : null;
  } catch {
    return null;
  }
}
