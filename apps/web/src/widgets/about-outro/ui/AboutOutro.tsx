import Link from 'next/link';
import { ScrollReveal } from '@/shared/ui/ScrollReveal';
import { fetchRecruitingCounts } from '../api/fetchRecruitingCounts';

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

/** 한국 시각으로 이번 주 월요일부터 일요일까지. 서버 시간대와 상관없게 UTC 함수로만 읽는다. */
function thisWeek(): { weekday: string; date: number; isToday: boolean }[] {
  const now = Date.now() + KST_OFFSET_MS;
  const today = (new Date(now).getUTCDay() + 6) % 7;
  return WEEKDAYS.map((weekday, index) => ({
    weekday,
    date: new Date(now + (index - today) * DAY_MS).getUTCDate(),
    isToday: index === today,
  }));
}

/** 마지막 화면. 아직 비어 있는 이번 주 달력을 보여 주고 첫 스크랩으로 보낸다. 날짜와 숫자는 한 시간마다 다시 만든다. */
export async function AboutOutro() {
  const counts = await fetchRecruitingCounts();

  return (
    <ScrollReveal
      cover
      nudge="[data-today]"
      className="flex flex-col items-center relative z-10 min-h-svh justify-center bg-blue-600 px-5 py-16 text-center text-white sm:px-8"
    >
      <h2
        data-reveal
        className="text-display-36 leading-tight font-bold tracking-tight break-keep sm:text-display-60"
      >
        이번 주 내 달력,
        <br />
        아직 비어 있어요
      </h2>

      <ol className="mt-12 grid w-full max-w-4xl grid-cols-7 gap-1.5 sm:mt-16 sm:gap-3">
        {thisWeek().map((day) => (
          <li
            key={day.weekday}
            data-reveal
            data-today={day.isToday || undefined}
            className={`flex aspect-[1/2] flex-col items-center rounded-md pt-2 sm:aspect-[4/5] sm:rounded-2xl sm:pt-5 ${day.isToday ? 'bg-white text-blue-600' : 'border border-dashed border-white/50'}`}
          >
            <span className="text-xs sm:text-sm">{day.weekday}</span>
            <span className="mt-1 text-lg font-bold tabular-nums sm:text-display-30">
              {day.date}
            </span>
            {day.isToday ? <span className="mt-1 text-xs font-bold sm:text-sm">오늘</span> : null}
          </li>
        ))}
      </ol>

      <div data-reveal>
        <Link
          href="/"
          className="mt-12 inline-block rounded-full bg-white px-10 py-5 text-lg font-bold text-blue-600 transition-colors hover:bg-blue-50 sm:mt-16"
        >
          첫 공고 스크랩하기
        </Link>
      </div>
      {counts ? (
        <p data-reveal className="mt-6 text-base text-balance break-keep">
          지금 채용공고 {counts.all.toLocaleString('ko-KR')}개, 인턴{' '}
          {counts.intern.toLocaleString('ko-KR')}개가 모집 중이에요.
        </p>
      ) : null}
    </ScrollReveal>
  );
}
