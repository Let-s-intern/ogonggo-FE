interface FeatureImage {
  src: string;
  width: number;
  height: number;
}

interface Feature {
  label: string;
  headline: string;
  body: string;
  href: string;
  linkLabel: string;
  /** 한 장이면 화면 캡처, 여러 장이면 목록 카드다. */
  images: readonly FeatureImage[];
}

/** 이미지는 2026-12-28 운영 화면을 캡처한 것이다. 화면이 크게 바뀌면 다시 찍는다. */
export const FEATURES: readonly Feature[] = [
  {
    label: '채용공고',
    headline: '인턴만, 신입만 골라서 보세요',
    body: '채용 형태, 경력, 지역, 직무로 걸러볼 수 있어요. 괜찮은 공고는 스크랩해두고 나중에 다시 보면 돼요.',
    href: '/',
    linkLabel: '채용공고 보기',
    images: [{ src: '/about/jobs.webp', width: 1800, height: 1125 }],
  },
  {
    label: '공고 달력',
    headline: '이번 주에 뭐가 마감인지 바로 보여요',
    body: '날짜를 누르면 그날 마감하는 공고가 나와요. 엑셀에 마감일을 따로 적어두지 않아도 돼요.',
    href: '/calendar',
    linkLabel: '달력 보기',
    images: [{ src: '/about/calendar.webp', width: 1800, height: 1125 }],
  },
  {
    label: '교육·부트캠프',
    headline: '배우고 싶은 게 있다면',
    body: '부트캠프, KDT, 새싹 과정을 모집 중인지 확인하면서 고를 수 있어요.',
    href: '/bootcamps',
    linkLabel: '교육 과정 보기',
    images: [
      { src: '/about/bootcamp-1.webp', width: 600, height: 647 },
      { src: '/about/bootcamp-2.webp', width: 600, height: 647 },
      { src: '/about/bootcamp-3.webp', width: 600, height: 647 },
    ],
  },
  {
    label: '사이드·스터디',
    headline: '같이 할 사람도 구할 수 있어요',
    body: '사이드 프로젝트 팀원이나 스터디원을 찾는 글을 보고, 직접 올릴 수도 있어요.',
    href: '/side-studies',
    linkLabel: '모집글 보기',
    images: [{ src: '/about/side-study.webp', width: 600, height: 722 }],
  },
];
