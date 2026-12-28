import Link from 'next/link';
import { JobCard } from '@/entities/job/ui/JobCard';
import { ScrollReveal } from '@/shared/ui/ScrollReveal';
import { fetchClosingInterns } from '../api/fetchClosingInterns';

/** 곧 마감하는 실제 인턴 공고. 목록과 같은 카드라 이 자리에서 바로 스크랩할 수 있다. */
export async function AboutClosingSoon() {
  const jobs = await fetchClosingInterns();
  if (jobs.length === 0) {
    return null;
  }

  return (
    <ScrollReveal
      className="flex min-h-svh flex-col justify-center px-5 py-16 sm:px-8"
      nudge="li button"
      scrubSeconds={0.8}
    >
      <div className="mx-auto w-full max-w-6xl">
        <div
          data-reveal
          className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <h2 className="text-display-30 leading-tight font-bold tracking-tight break-keep text-gray-900 sm:text-display-48">
              곧 마감하는 인턴이에요
            </h2>
            <p className="mt-4 text-base leading-relaxed break-keep text-gray-600 sm:text-lg">
              마음에 드는 곳이 있으면 북마크부터 눌러두세요.
            </p>
          </div>
          <Link
            href="/"
            className="shrink-0 text-base font-semibold text-blue-600 underline-offset-4 hover:underline"
          >
            공고 더 보기
          </Link>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:mt-14 lg:grid-cols-4 lg:gap-x-6">
          {jobs.map((job, index) => (
            <li key={job.id} data-reveal>
              <JobCard
                job={job}
                impressionSource="OTHER"
                tracking={{ listSource: 'about', listPosition: index + 1, pageNumber: 1 }}
              />
            </li>
          ))}
        </ul>
      </div>
    </ScrollReveal>
  );
}
