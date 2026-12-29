export type HeroScreen =
  | 'jobs'
  | 'bootcamps'
  | 'activities'
  | 'activity'
  | 'contest'
  | 'side-studies'
  | 'concerns'
  | 'community';

/** 헤드라인 한 조각. `accent`가 있으면 강조색으로 그린다(지금은 jobs의 "딱!"·"쏙!"뿐이다). */
export interface HeroSegment {
  text: string;
  accent?: boolean;
  /** 강조 조각을 살짝 돌려 띄운다. 목업에서 "딱!"만 그렇고 "쏙!"은 똑바로 서 있다. */
  tilted?: boolean;
}

export interface HeroTheme {
  /** 박스 배경 이미지(`public/hero/`). 흐릿한 원형 블롭이 이미지 안에 들어 있다. */
  backgroundImage: string;
  /** 배지 pill 배경·글자색. 돋보기 아이콘도 글자색을 따른다. */
  badgeBg: string;
  badgeText: string;
  /** 강조 조각(`accent`)의 글자색. 없으면 민트(`#1BC47D`)다. */
  accentText?: string;
}

export interface HeroConfig {
  badge: string;
  /** 줄 단위 배열. 각 줄은 강조 여부가 다른 조각들의 배열이다. */
  lines: HeroSegment[][];
  theme: HeroTheme;
}

const ACTIVITY_THEME: HeroTheme = {
  backgroundImage: '/hero/bootcamps.png',
  badgeBg: 'bg-[#BBEDD8]',
  badgeText: 'text-[#009C89]',
};

/**
 * 히어로 네 화면의 문구·색. v8 목업(`docs/asset/v8 히어로/`)에서 배경은 PNG 그대로 쓰고,
 * 배지와 헤드라인은 같은 폴더의 SVG(글자가 윤곽선으로 변환돼 있다)에서 색과 크기를 읽어
 * 코드로 옮겼다 — 문구가 이미지 안에 있으면 검색 봇이 `<h1>`을 읽지 못한다.
 *
 * `tokens.css`에 있는 색(`blue-100`·`blue-500`·`gray-600`)은 토큰으로 쓰고, 민트 두 색과
 * 틸 글자색은 토큰에 스케일이 없어 목업의 hex를 그대로 쓴다.
 */
export const HERO_CONTENT: Record<HeroScreen, HeroConfig> = {
  jobs: {
    badge: '지원해볼 만한 공고만 엄선했어요',
    lines: [
      [{ text: '커리어 여정에 ' }, { text: '딱!', accent: true, tilted: true }, { text: ' 맞는' }],
      [{ text: '채용공고만 ' }, { text: '쏙!', accent: true }, { text: ' 보여드려요' }],
    ],
    theme: {
      backgroundImage: '/hero/jobs.png',
      badgeBg: 'bg-blue-100',
      badgeText: 'text-blue-500',
      // 광고 구좌 시안(`.claude/tasks/memos/광고-시스템-시안/images/home-pc-guest.png`)의 `딱!`·`NN개` 는 파랑이다.
      accentText: 'text-blue-500',
    },
  },
  bootcamps: {
    badge: '부트캠프 · KDT · 무료 교육까지',
    lines: [[{ text: '실무를 배울 수 있는' }], [{ text: '교육만 골라 모았어요' }]],
    theme: {
      backgroundImage: '/hero/bootcamps.png',
      badgeBg: 'bg-[#BBEDD8]',
      badgeText: 'text-[#009C89]',
    },
  },
  // `/activities` 의 세 탭(전체·대외활동·공모전). 배경과 색은 시안이 부트캠프와 같다.
  activities: {
    badge: '서포터즈 · 봉사단 · 공모전',
    lines: [[{ text: '관심 분야의 활동으로' }], [{ text: '나만의 경쟁력을 쌓아보세요' }]],
    theme: ACTIVITY_THEME,
  },
  activity: {
    badge: '서포터즈 · 봉사단 · 기자단',
    lines: [[{ text: '관심 분야의 대외활동으로' }], [{ text: '나만의 경쟁력을 쌓아보세요' }]],
    theme: ACTIVITY_THEME,
  },
  contest: {
    badge: '아이디어 · 디자인 · 영상 · IT',
    lines: [[{ text: '관심 분야의 공모전으로' }], [{ text: '나만의 경쟁력을 쌓아보세요' }]],
    theme: ACTIVITY_THEME,
  },
  'side-studies': {
    badge: '사이드 프로젝트 · 스터디 모집 게시판',
    lines: [[{ text: '혼자 말고,' }], [{ text: '함께할 사람을 찾아보세요' }]],
    theme: {
      backgroundImage: '/hero/side-studies.png',
      badgeBg: 'bg-[#D1F3E5]',
      badgeText: 'text-gray-600',
    },
  },
  /**
   * `docs/asset/v13 취준고민/목록.webp`. 배경은 같은 폴더의 `히어로 배경.png`(1360x268)를 그대로 둔
   * `public/hero/concerns.png` 다. 배지 바탕은 시안 그대로(`#D1F3E6`)이고, 글자는 시안의 옅은
   * 초록이 이 바탕에서 읽히지 않아 `오공고 답변` 배지와 같은 `emerald-700` 으로 둔다.
   */
  concerns: {
    badge: '공고부터 면접까지, 취준생들의 이야기를 살펴보세요.',
    lines: [[{ text: '취업 준비하다 막히는 순간' }], [{ text: '여기서 물어보세요' }]],
    theme: {
      backgroundImage: '/hero/concerns.png',
      badgeBg: 'bg-[#D1F3E6]',
      badgeText: 'text-emerald-700',
    },
  },
  /**
   * `/community`(이슈 #569). 시안은 `.claude/tasks/todo/오공고 커무니티/image copy.png` 이고, 배경은 같은 폴더의
   * `image.png`(1360x268, 흐린 오공고 로고)를 그대로 둔 `public/hero/community.png` 다. 배지는 채용공고와 같은 파랑이다.
   */
  community: {
    badge: '오공고 커뮤니티',
    lines: [[{ text: '막막하고 외로운 취준,' }], [{ text: '함께라면 달라집니다' }]],
    theme: {
      backgroundImage: '/hero/community.png',
      badgeBg: 'bg-blue-100',
      badgeText: 'text-blue-500',
    },
  },
};

/**
 * 홈(채용공고) 히어로 헤드라인. 광고 구좌 시안(`home-pc-guest.png`·`home-pc-member.png`, 이슈 #573)대로 첫 줄은
 * 로그인 여부로, 둘째 줄은 공고 수로 갈린다. `HERO_CONTENT.jobs.lines` 는 그대로 두어 공유 이미지(`og/sectionOgImage`)가 쓴다.
 *
 * - `name` 이 있으면 `{이름}님께 딱! 맞는`(높임말, 2026-11-06 사용자), 없으면 `지금 딱! 필요한`
 * - `count` 가 있으면 `채용공고가 NN개 올라왔어요`, 없으면(받지 못함) 숫자 없이 `채용공고가 매일 올라와요`
 */
export function jobsHeroLines(name: string | undefined, count: number | null): HeroSegment[][] {
  const first: HeroSegment[] = name
    ? [{ text: `${name}님께 ` }, { text: '딱!', accent: true, tilted: true }, { text: ' 맞는' }]
    : [{ text: '지금 ' }, { text: '딱!', accent: true, tilted: true }, { text: ' 필요한' }];
  const second: HeroSegment[] =
    count === null
      ? [{ text: '채용공고가 매일 올라와요' }]
      : [
          { text: '채용공고가 ' },
          { text: `${count.toLocaleString('ko-KR')}개`, accent: true },
          { text: ' 올라왔어요' },
        ];
  return [first, second];
}

/**
 * `HeroSkeleton`이 자리를 잡는 높이(px). 목업 배경 PNG의 높이다 — 부트캠프·사이드스터디가
 * 308, 채용공고만 강조 글자("딱!"·"쏙!")가 커서 328이다. 스켈레톤은 목록 두 화면과 홈이
 * 같이 쓰므로 둘 중 많은 쪽인 308을 둔다.
 */
export const HERO_HEIGHT = 308;
