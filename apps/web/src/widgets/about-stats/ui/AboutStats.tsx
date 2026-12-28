import { fetchRecruitingCounts } from '../api/fetchRecruitingCounts';
import { CountUp } from './CountUp';

/** 지금 모집 중인 공고와 교육 과정 수. 한 시간마다 다시 받은 실제 값이다. */
export async function AboutStats() {
  const counts = await fetchRecruitingCounts();
  if (!counts) {
    return null;
  }

  const stats = [
    { value: counts.jobs, label: '채용공고' },
    { value: counts.bootcamps, label: '교육·부트캠프' },
  ];

  return (
    <section className="px-5 py-32 text-center sm:px-8 sm:py-48">
      <h2 className="text-display-24 font-bold tracking-tight text-gray-900 sm:text-display-36">
        지금 모집 중이에요
      </h2>
      <dl className="mt-14 flex flex-col justify-center gap-14 sm:flex-row sm:gap-28">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse">
            <dt className="mt-4 text-base text-gray-600">{stat.label}</dt>
            <dd className="text-display-60 font-bold tracking-tight text-blue-500 tabular-nums sm:text-display-72">
              <CountUp value={stat.value} />
              <span className="ml-1 text-display-30 text-gray-900 sm:text-display-36">개</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
