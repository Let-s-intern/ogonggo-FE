import Link from 'next/link';
import { toJobInfo } from '@/entities/job/model/analytics';
import {
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_TYPE_LABELS,
  formatRegion,
} from '@/entities/job/model/labels';
import type { JobSummary } from '@/entities/job/model/types';
import { JobCardLink } from '@/entities/job/ui/JobCardLink';
import { Badge } from '@ogonggo/ui';
import { alwaysOpenLabel, computeDaysRemaining } from '@/shared/lib/dday';
import { formatDateDots } from '@/shared/lib/localDate';
import { ChevronIcon } from '@/shared/ui/icons';

const VISIBLE_COUNT = 4;
/** 마감까지 이보다 많이 남으면 `D-740` 같은 숫자 대신 마감일을 적는다. 세 자리 D-day 는 남은 기간으로 읽히지 않는다. */
const DDAY_MAX_DAYS = 99;
const BADGE_CLASS = 'shrink-0 rounded-lg px-2 py-1 text-xs font-bold';

/**
 * 공고 한 줄의 마감 배지. 크기와 색은 공고 카드(`JobCard`)의 배지와 같다 — 상세 헤더용 `DdayBadge` 는 이 좁은 카드에는
 * 너무 크다. 상시 채용은 `상시채용`, 마감이 먼 공고는 마감일, 그 밖에는 `D-n` 이다.
 */
function DeadlineBadge({ job }: { job: JobSummary }) {
  const days = computeDaysRemaining(job.recruitmentType, job.recruitmentEndAt);
  if (days === null) {
    return job.recruitmentType === 'ALWAYS_OPEN' || !job.recruitmentEndAt ? (
      <Badge tone="main" className={BADGE_CLASS}>
        {alwaysOpenLabel('job')}
      </Badge>
    ) : null;
  }
  if (days > DDAY_MAX_DAYS && job.recruitmentEndAt) {
    return (
      <Badge tone="neutral" className={BADGE_CLASS}>
        ~{formatDateDots(job.recruitmentEndAt)}
      </Badge>
    );
  }
  return (
    <Badge tone={days <= 1 ? 'urgent' : 'main'} className={BADGE_CLASS}>
      {days === 0 ? 'D-DAY' : `D-${days}`}
    </Badge>
  );
}

/**
 * 공고 한 줄: 회사명과 마감 배지, 제목, 고용 형태·경력·지역. 공고 상세의 `기업 정보` 탭
 * (`widgets/job-detail/ui/CompanyTab.tsx`)도 이 줄을 쓴다. `position` 은 목록 안의 순서(1부터)다.
 */
export function CompanyJobRow({ job, position }: { job: JobSummary; position: number }) {
  return (
    <JobCardLink
      href={`/jobs/${job.id}`}
      className="group block py-4"
      jobId={job.id}
      jobInfo={toJobInfo(job)}
      tracking={{ listSource: 'company_hall', listPosition: position, pageNumber: 1 }}
      impressionSource="OTHER"
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <span className="truncate text-xs text-gray-500">{job.companyName}</span>
        <DeadlineBadge job={job} />
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-bold break-keep text-gray-900 transition-colors group-hover:text-blue-500">
        {job.title}
      </p>
      <p className="mt-1.5 text-xs text-gray-500">
        {[
          job.employmentType ? EMPLOYMENT_TYPE_LABELS[job.employmentType] : undefined,
          job.experienceType ? EXPERIENCE_TYPE_LABELS[job.experienceType] : undefined,
          formatRegion(job.region),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </JobCardLink>
  );
}

/**
 * 시안 오른쪽의 `채용 중인 공고` 카드. 공고는 `fetchCompanyJobs` 가 받은 이 회사의 모집 중 공고이고, 앞의 네 건만 보인다.
 * 네 건을 넘으면 `전체 보기` 가 회사별 공고 목록(`/companies/{id}/jobs`)으로 보낸다. 전에는 채용공고 목록의 이름 검색으로
 * 보냈는데, 검색은 제목·본문도 봐서 건수가 어긋났다(2026-12-26 운영 실측: 에이피알 20건 → 검색 0건, 쿠팡 10건 → 36건).
 * 네 건 이하면 다 보인 것이라 버튼이 없다. 모집 중인 공고가 없으면 카드는 남기고 그 사실을 적는다.
 */
export function CompanyJobs({
  companyId,
  companyName,
  jobs,
  hasMore,
}: {
  companyId: number;
  companyName: string;
  jobs: JobSummary[];
  /** 찾은 것보다 더 있을 수 있는지. 그러면 건수 뒤에 `+` 를 붙인다. */
  hasMore: boolean;
}) {
  const moreHref =
    jobs.length === 0
      ? '/'
      : jobs.length > VISIBLE_COUNT
        ? `/companies/${companyId}/jobs`
        : undefined;
  return (
    <section className="rounded-xl border border-gray-200">
      <div className="border-b border-gray-100 p-5">
        <h2 className="text-lg font-bold text-gray-900">
          채용 중인 공고{' '}
          <span className="text-blue-500">
            {jobs.length}
            {hasMore ? '+' : ''}
          </span>
        </h2>
        <p className="mt-1 text-xs text-gray-500">현재 모집 중인 포지션</p>
      </div>
      {jobs.length > 0 ? (
        <ul className="divide-y divide-gray-100 px-5">
          {jobs.slice(0, VISIBLE_COUNT).map((job, index) => (
            <li key={job.id}>
              <CompanyJobRow job={job} position={index + 1} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-gray-500">지금 모집 중인 공고가 없어요.</p>
      )}
      {moreHref ? (
        <div className="p-5 pt-1">
          <Link
            href={moreHref}
            className="flex h-11 items-center justify-center gap-1 rounded-lg bg-blue-500 text-sm font-semibold text-white transition-colors hover:bg-blue-600"
          >
            {jobs.length > 0 ? `${companyName} 채용공고 전체 보기` : '다른 채용공고 보러 가기'}
            <ChevronIcon direction="right" className="h-4 w-4" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}
