import {
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_TYPE_LABELS,
  JOB_FIELD_LABELS,
  JOB_ROLES,
} from '@/entities/job/model/labels';
import type { JobSummary } from '@/entities/job/model/types';

export interface Share {
  code: string;
  label: string;
  count: number;
  /** 값이 있는 공고 가운데 비율(0~100). */
  pct: number;
}

/** 공고가 이보다 적으면 비율이 뜻이 없어 채용 경향을 그리지 않는다(시안 `정보 부족.png`). */
export const MIN_JOBS_FOR_STATS = 5;

function distribution(
  jobs: JobSummary[],
  pick: (job: JobSummary) => string | undefined | null,
  labelOf: (code: string) => string | undefined,
): Share[] {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const code = pick(job);
    if (code) {
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return [...counts.entries()]
    .map(([code, count]) => ({
      code,
      label: labelOf(code) ?? code,
      count,
      pct: (count / total) * 100,
    }))
    .sort((a, b) => b.count - a.count);
}

export type CompanyJobStats = ReturnType<typeof buildCompanyJobStats>;

/**
 * 오공고에 등록된 이 회사 공고(모집 중 + 마감)로 채용 경향을 집계한다. 목록 응답의 필드만 쓴다.
 * 기업관 프로토타입(`company-hall-prototype/lib/jobStats.ts`)의 집계 가운데 시안에 있는 것만 옮겼다.
 */
export function buildCompanyJobStats(recruiting: JobSummary[], closed: JobSummary[], now: Date) {
  const byId = new Map<number, JobSummary>();
  for (const job of [...recruiting, ...closed]) {
    byId.set(job.id, job);
  }
  const all = [...byId.values()];
  const total = all.length;

  const alwaysOpen = all.filter((job) => job.recruitmentType === 'ALWAYS_OPEN').length;
  const periods = all
    .filter(
      (job) => job.recruitmentType === 'PERIOD' && job.recruitmentStartAt && job.recruitmentEndAt,
    )
    .map(
      (job) =>
        (new Date(job.recruitmentEndAt!).getTime() - new Date(job.recruitmentStartAt!).getTime()) /
        86_400_000,
    )
    .filter((days) => days >= 0 && days < 400);

  // 최근 12개월의 월별 등록 수(`registeredAt`). 인턴은 따로 센다.
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const inMonth = all.filter((job) => (job.registeredAt ?? '').startsWith(month));
    return {
      month,
      total: inMonth.length,
      intern: inMonth.filter((job) => job.employmentType === 'INTERN').length,
    };
  });

  return {
    total,
    recruiting: recruiting.length,
    closed: closed.length,
    alwaysOpenPct: total ? (alwaysOpen / total) * 100 : 0,
    avgPeriodDays: periods.length
      ? periods.reduce((sum, days) => sum + days, 0) / periods.length
      : undefined,
    employment: distribution(
      all,
      (job) => job.employmentType,
      (code) => EMPLOYMENT_TYPE_LABELS[code as keyof typeof EMPLOYMENT_TYPE_LABELS],
    ),
    experience: distribution(
      all,
      (job) => job.experienceType,
      (code) => EXPERIENCE_TYPE_LABELS[code as keyof typeof EXPERIENCE_TYPE_LABELS],
    ),
    field: distribution(
      all,
      (job) => job.jobField,
      (code) => JOB_FIELD_LABELS[code as keyof typeof JOB_FIELD_LABELS],
    ),
    role: distribution(
      all,
      (job) => job.jobRole,
      (code) => JOB_ROLES[code as keyof typeof JOB_ROLES]?.label,
    ),
    monthly,
  };
}
