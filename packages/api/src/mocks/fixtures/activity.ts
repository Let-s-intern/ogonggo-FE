import type { ActivitySummaryResponse } from '../../activities';

/**
 * 광고로 거는 대외활동·공모전. 웹 목데이터(`apps/web/src/entities/activity/model/mockActivities.json`)에 있는 글이라 카드를
 * 누르면 상세가 열린다. 글 번호를 그대로 쓴다.
 */
export const ACTIVITY_FIXTURES: ActivitySummaryResponse[] = [
  {
    id: 373869,
    type: 'ACTIVITY',
    title: '[주식회사 갈라랩스] AI 에이전트 갈비스 베타테스터 모집 (서포터즈 1기)',
    companyName: '갈라랩스',
    fields: ['SUPPORTERS'],
    targets: ['UNIVERSITY_STUDENT', 'GENERAL'],
    regions: ['NATIONWIDE'],
    benefits: ['EVENT_PARTICIPATION', 'CERTIFICATE'],
    recruitmentStartAt: '2026-12-26T00:00:00',
    recruitmentEndAt: '2027-01-30T23:59:59',
    activityStartDate: '2027-01-01',
    activityEndDate: '2027-02-28',
    representativeImageUrl: 'https://api.linkareer.com/attachments/1024142',
  },
  {
    id: 373919,
    type: 'CONTEST',
    title: '[GSC 글로벌영어말하기대회 운영위원회] 제1회 GSC 글로벌영어말하기대회 참가자 모집',
    companyName: 'GSC 글로벌영어말하기대회 운영위원회',
    fields: ['CONTEST_ETC'],
    targets: ['NO_LIMIT'],
    regions: [],
    benefits: ['CONTEST_BENEFIT_ETC', 'AWARD'],
    recruitmentStartAt: '2026-12-24T00:00:00',
    recruitmentEndAt: '2027-02-22T23:59:59',
    representativeImageUrl: 'https://api.linkareer.com/attachments/1024316',
  },
  {
    id: 373795,
    type: 'ACTIVITY',
    title: "세대통합 인권서포터즈 2기('다시 쓰는 명작동화 인권을 더하다')",
    companyName: '광교노인복지관',
    fields: ['SUPPORTERS', 'ACTIVITY_ETC'],
    targets: ['UNIVERSITY_STUDENT', 'GENERAL'],
    regions: [],
    benefits: ['VOLUNTEER_HOURS'],
    recruitmentStartAt: '2026-12-28T00:00:00',
    recruitmentEndAt: '2027-03-28T23:59:59',
    activityStartDate: '2027-01-15',
    representativeImageUrl: 'https://api.linkareer.com/attachments/1023917',
  },
  {
    id: 373903,
    type: 'CONTEST',
    title: '우분투하우스 AI영상 공모전',
    companyName: '주식회사 우분투하우스',
    fields: ['PLANNING_IDEA'],
    targets: ['NO_LIMIT'],
    regions: [],
    benefits: ['AWARD'],
    recruitmentStartAt: '2026-12-21T00:00:00',
    recruitmentEndAt: '2027-03-10T23:59:59',
    prizeAmount: 2000000,
    representativeImageUrl: 'https://api.linkareer.com/attachments/1024254',
  },
];
