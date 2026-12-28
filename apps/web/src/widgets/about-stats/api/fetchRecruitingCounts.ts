import {
  ListPublicBootcampsRecruitmentStatus,
  ListPublicJobsRecruitmentStatus,
  listPublicBootcamps,
  listPublicJobs,
} from '@ogonggo/api';
import type {
  SuccessResponsePageResponseUserBootcampSummaryResponse,
  SuccessResponsePageResponseUserJobSummaryResponse,
} from '@ogonggo/api';

const HOURLY = { next: { revalidate: 3600 } };

/** 모집 중인 공고와 교육 과정 수. 목록을 한 건만 받아 전체 건수를 읽는다. 받지 못하면 `null` 이고 구간을 그리지 않는다. */
export async function fetchRecruitingCounts(): Promise<{ jobs: number; bootcamps: number } | null> {
  try {
    const [jobs, bootcamps] = (await Promise.all([
      listPublicJobs(
        { size: 1, recruitmentStatus: ListPublicJobsRecruitmentStatus.RECRUITING },
        HOURLY,
      ),
      listPublicBootcamps(
        { size: 1, recruitmentStatus: ListPublicBootcampsRecruitmentStatus.RECRUITING },
        HOURLY,
      ),
    ])) as unknown as [
      SuccessResponsePageResponseUserJobSummaryResponse,
      SuccessResponsePageResponseUserBootcampSummaryResponse,
    ];
    const counts = {
      jobs: jobs.data?.pageInfo.totalElements ?? 0,
      bootcamps: bootcamps.data?.pageInfo.totalElements ?? 0,
    };
    return counts.jobs > 0 && counts.bootcamps > 0 ? counts : null;
  } catch {
    return null;
  }
}
