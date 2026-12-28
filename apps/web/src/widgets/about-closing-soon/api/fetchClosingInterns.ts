import {
  ListPublicJobsEmploymentTypeItem,
  ListPublicJobsRecruitmentStatus,
  ListPublicJobsSort,
  listPublicJobs,
} from '@ogonggo/api';
import type { SuccessResponsePageResponseUserJobSummaryResponse } from '@ogonggo/api';
import type { JobSummary } from '@/entities/job/model/types';

const CARD_COUNT = 4;

/**
 * 마감이 가까운 인턴 공고. 한 회사가 여러 건을 올려도 한 건만 쓰고, 표지 그림이 있는 것만 고른다.
 * 받지 못하거나 네 건이 안 되면 빈 배열이고 구간을 그리지 않는다.
 */
export async function fetchClosingInterns(): Promise<JobSummary[]> {
  try {
    const response = (await listPublicJobs(
      {
        size: 60,
        sort: ListPublicJobsSort.DEADLINE,
        recruitmentStatus: ListPublicJobsRecruitmentStatus.RECRUITING,
        employmentType: [ListPublicJobsEmploymentTypeItem.INTERN],
      },
      { next: { revalidate: 3600 } },
    )) as unknown as SuccessResponsePageResponseUserJobSummaryResponse;

    const byCompany = new Map<string, JobSummary>();
    for (const job of response.data?.items ?? []) {
      if (job.recruitmentEndAt && job.coverImageUrl && !byCompany.has(job.companyName)) {
        byCompany.set(job.companyName, job);
      }
    }
    const jobs = [...byCompany.values()].slice(0, CARD_COUNT);
    return jobs.length === CARD_COUNT ? jobs : [];
  } catch {
    return [];
  }
}
