import Link from 'next/link';
import { fetchRecruitingCounts } from '../api/fetchRecruitingCounts';

/** 마지막 화면. 영상의 끝과 같은 파란 바탕에서 첫 스크랩으로 보낸다. 숫자는 한 시간마다 다시 받은 실제 값이다. */
export async function AboutOutro() {
  const counts = await fetchRecruitingCounts();

  return (
    <section className="bg-blue-600 px-5 py-28 text-center text-white sm:py-40">
      <h2 className="text-display-36 leading-tight font-bold tracking-tight break-keep sm:text-display-60">
        가고 싶은 회사부터
        <br />
        스크랩해 보세요
      </h2>
      {counts ? (
        <p className="mt-6 text-lg text-balance break-keep sm:text-xl">
          지금 채용공고 {counts.all.toLocaleString('ko-KR')}개가 모집 중이에요. 그중 인턴은{' '}
          {counts.intern.toLocaleString('ko-KR')}개예요.
        </p>
      ) : null}
      <Link
        href="/"
        className="mt-10 inline-block rounded-full bg-white px-9 py-4.5 text-lg font-bold text-blue-600 transition-colors hover:bg-blue-50"
      >
        첫 공고 스크랩하기
      </Link>
      <p className="mt-20 text-base text-balance break-keep">
        <Link href="/bootcamps" className="underline underline-offset-4">
          부트캠프
        </Link>
        와{' '}
        <Link href="/side-studies" className="underline underline-offset-4">
          사이드 프로젝트·스터디 모집글
        </Link>
        도 스크랩할 수 있어요.
      </p>
    </section>
  );
}
