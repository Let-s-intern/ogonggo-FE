import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  AdminCompanyMemberResponse,
  AdminGeneralMemberResponse,
  AdminGeneralMemberResponseRole,
  PageResponseAdminCompanyMemberResponse,
  PageResponseAdminGeneralMemberResponse,
} from '../../generated/admin/models';
import {
  COMPANY_MEMBER_FIXTURES,
  USER_MEMBER_FIXTURES,
  type CompanyMemberSummary,
  type UserMemberSummary,
} from '../fixtures/admin-member';
import { ADMIN_JOB_FIXTURES } from '../fixtures/admin-content';
import { activityFor } from '../fixtures/admin-member-activity';
import { matches, notFound, ok, paginate, readPaging } from './paging';

/**
 * 회원 목록·상세 핸들러.
 *
 * 두 화면 모두 읽기 전용이다. 제재는 운영자가 쿼리로 걸고 콘솔은 그 결과를 보여주기만 한다
 * (PRD "하지 않는 것"). 그래서 상태를 바꾸는 핸들러가 없다.
 *
 * 목록 둘은 admin 스펙에 있다(`GET /api/v1/admin/general-members`·`company-members`). 경로·
 * 파라미터·응답 타입을 생성물에 맞춘다. 상세 둘은 백엔드에 없어 예전 경로
 * (`/api/v1/admin/members/...`) 와 픽스처 모양 그대로 남는다. 목록의 `userId` 가 픽스처의 `id`
 * 라서 목 모드에서는 목록에서 상세로 이어진다.
 */

/**
 * 가입일 범위 필터. API 처럼 `YYYY-MM-DD` 를 받고 양끝을 포함한다.
 *
 * 날짜끼리 비교하려고 가입 시각을 로컬 날짜로 자른다. 문자열 비교로 충분하다.
 */
function joinedBetween(joinedAt: string, from: string, to: string): boolean {
  const date = new Date(joinedAt);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const joinedDate = `${date.getFullYear()}-${month}-${day}`;
  return (!from || joinedDate >= from) && (!to || joinedDate <= to);
}

/** 목록 둘이 같이 읽는 파라미터. 스펙에 없는 이름은 읽지 않는다. */
function readMemberFilters(url: URL) {
  return {
    keyword: url.searchParams.get('keyword')?.trim() ?? '',
    status: url.searchParams.get('status') ?? '',
    joinedFrom: url.searchParams.get('joinedFrom') ?? '',
    joinedTo: url.searchParams.get('joinedTo') ?? '',
    ...readPaging(url),
  };
}

const byJoinedAtDesc = (a: { joinedAt: string }, b: { joinedAt: string }) =>
  new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime();

/**
 * 픽스처를 목록 응답 한 행으로 옮긴다. 픽스처에 없는 칸(이름·학교·희망 조건 등) 은 비워 둔다 —
 * 스펙에서 전부 선택 필드다.
 */
/**
 * 렛츠커리어에서 받아 오는 프로필 칸. 지어낸 값이다. 프로필을 비운 회원도 있어 세 명에 한 명은
 * 값이 없다.
 */
const GENERAL_PROFILES: Partial<AdminGeneralMemberResponse>[] = [
  {
    name: '김민수',
    university: '서울대학교',
    major: '경영학과',
    grade: 'FOURTH',
    wishField: '마케팅',
    wishJob: '퍼포먼스 마케터',
    wishIndustry: 'IT·플랫폼',
    wishEmploymentType: '정규직',
    wishCompany: '토스',
  },
  {
    name: '이서연',
    university: '연세대학교',
    major: '컴퓨터과학과',
    grade: 'GRADUATE',
    wishField: '개발',
    wishJob: '프론트엔드 개발자',
    wishIndustry: '핀테크',
    wishEmploymentType: '정규직',
  },
  {},
];

/**
 * 회원별 역할. 바꾸면 목록에 바로 반영되도록 모듈 안에 들고 있다(새로고침하면 처음으로 돌아간다).
 * 여기 없는 회원은 `USER` 다.
 */
const roleStore = new Map<number, AdminGeneralMemberResponseRole>([
  [1, 'ADMIN'],
  [2, 'MENTOR'],
  [5, 'MENTOR'],
]);

/**
 * 일반 회원 목록이 보이는 이름. 목록은 렛츠커리어 프로필의 이름을 주고 프로필이 없으면 비어 있다.
 * 고객사 담당자처럼 같은 회원을 다른 목에서 이름으로 보일 때 같은 이름이 나오게 한다.
 */
export const generalMemberName = (userId: number): string | undefined =>
  GENERAL_PROFILES[(userId - 1) % GENERAL_PROFILES.length]?.name;

const toGeneralMember = (member: UserMemberSummary): AdminGeneralMemberResponse => ({
  ...GENERAL_PROFILES[(member.id - 1) % GENERAL_PROFILES.length],
  userId: member.id,
  letsCareerUserId: 1000 + member.id,
  role: roleStore.get(member.id) ?? 'USER',
  // 세 명에 한 명은 유입 구분을 아직 정하지 못한 회원(응답 null)으로 둔다.
  inflowSource: member.id % 3 === 0 ? undefined : member.id % 3 === 1 ? 'LETSCAREER' : 'OGONGGO',
  status: member.status,
  joinedAt: member.joinedAt,
  nickname: member.nickname,
  email: member.email,
});

/** 픽스처의 담당자 이메일을 로그인 이메일 자리에 넣는다. 둘 다 지어낸 값이다. */
const toCompanyMember = (member: CompanyMemberSummary): AdminCompanyMemberResponse => ({
  userId: member.id,
  email: member.managerEmail,
  status: member.status,
  joinedAt: member.joinedAt,
  organizationName: member.companyName,
  managerName: member.managerName,
  // 연락처와 알림 이메일은 지어낸 값이다. 알림 이메일을 따로 두지 않은 회사도 있게 짝수 id 만 채운다.
  managerPhone: `010-${String(1000 + member.id).padStart(4, '0')}-${String(member.id * 37)
    .padStart(4, '0')
    .slice(-4)}`,
  notificationEmail: member.id % 2 === 0 ? `recruit${member.id}@example.com` : undefined,
});

const listGeneralMembersHandler = http.get('*/api/v1/admin/general-members', ({ request }) => {
  const url = new URL(request.url);
  const { keyword, status, joinedFrom, joinedTo, page, size } = readMemberFilters(url);
  const role = url.searchParams.get('role') ?? '';

  const filtered = USER_MEMBER_FIXTURES.filter((member) => {
    if (keyword && !matches(`${member.nickname} ${member.email}`, keyword)) {
      return false;
    }
    if (status && member.status !== status) {
      return false;
    }
    if (role && (roleStore.get(member.id) ?? 'USER') !== role) {
      return false;
    }
    return joinedBetween(member.joinedAt, joinedFrom, joinedTo);
  });

  const body: PageResponseAdminGeneralMemberResponse = paginate(
    [...filtered].sort(byJoinedAtDesc).map(toGeneralMember),
    page,
    size,
  );
  return HttpResponse.json(ok(body), { status: 200 });
});

/**
 * `getGeneralMember`(`GET /api/v1/admin/general-members/{userId}`, LC-3530). 목록 항목에 북마크와 작성 글을
 * 더한다. 요청을 셋으로 나누면 화면이 세 번 흔들린다.
 */
const getUserMemberHandler = http.get('*/api/v1/admin/general-members/:userId', ({ params }) => {
  const memberId = Number(params.userId);
  const member = USER_MEMBER_FIXTURES.find((fixture) => fixture.id === memberId);
  if (!member) {
    return HttpResponse.json(notFound('회원을 찾을 수 없습니다.'), { status: 404 });
  }
  return HttpResponse.json(ok({ ...toGeneralMember(member), ...activityFor(memberId) }), {
    status: 200,
  });
});

/** 공백·대소문자를 뺀 값. 회원 찾기용 `managerName` 필터가 같은 값만 찾을 때 쓴다. */
const squash = (value: string | undefined) => (value ?? '').replace(/\s/g, '').toLowerCase();

const listCompanyMembersHandler = http.get('*/api/v1/admin/company-members', ({ request }) => {
  const url = new URL(request.url);
  const { keyword, status, joinedFrom, joinedTo, page, size } = readMemberFilters(url);
  // 리드·고객사 상세에서 연결할 회원을 찾는 값. 부분 일치가 아니라 같은 값을 찾는다(LC-3704 PR #181).
  const managerName = squash(url.searchParams.get('managerName') ?? undefined);
  const phone = (url.searchParams.get('phone') ?? '').replace(/\D/g, '');
  const email = (url.searchParams.get('email') ?? '').trim().toLowerCase();

  const filtered = COMPANY_MEMBER_FIXTURES.filter((member) => {
    if (managerName && squash(member.managerName) !== managerName) return false;
    // 기업 회원 픽스처에는 담당자 전화번호가 없어 전화번호로 찾으면 아무도 나오지 않는다.
    if (phone) return false;
    if (email && member.managerEmail.toLowerCase() !== email) return false;
    if (
      keyword &&
      !matches(`${member.companyName} ${member.managerName} ${member.managerEmail}`, keyword)
    ) {
      return false;
    }
    if (status && member.status !== status) {
      return false;
    }
    return joinedBetween(member.joinedAt, joinedFrom, joinedTo);
  });

  const body: PageResponseAdminCompanyMemberResponse = paginate(
    [...filtered].sort(byJoinedAtDesc).map(toCompanyMember),
    page,
    size,
  );
  return HttpResponse.json(ok(body), { status: 200 });
});

/**
 * `getCompanyMember`(`GET /api/v1/admin/company-members/{userId}`, LC-3530). 목록 항목에 그 회사가 등록한
 * 공고를 더한다.
 *
 * 회사명으로 잇는다. 픽스처에 회사 id 가 없어서인데, 백엔드에는 외래키가 있을 자리다 —
 * 계약을 넘길 때 `companyId` 로 바꾼다.
 */
const getCompanyMemberHandler = http.get('*/api/v1/admin/company-members/:userId', ({ params }) => {
  const memberId = Number(params.userId);
  const member = COMPANY_MEMBER_FIXTURES.find((fixture) => fixture.id === memberId);
  if (!member) {
    return HttpResponse.json(notFound('비즈니스 회원을 찾을 수 없습니다.'), { status: 404 });
  }

  const jobs = ADMIN_JOB_FIXTURES.filter(
    (job) => job.source === 'COMPANY' && job.companyName === member.companyName,
  ).map((job) => ({
    id: job.id,
    title: job.title,
    visibility: job.visibility,
    reviewStatus: job.reviewStatus,
    registeredAt: job.registeredAt,
    viewCount: job.viewCount,
  }));

  // 가입 때 낸 정보는 지어낸 값이다. 리드·고객사 폼 채움을 목에서 보려고 직책·홈페이지·사업자번호(서버는 숫자만 준다)를 채운다.
  const signupInfo = {
    managerTitle: '채용 담당',
    homepageUrl: `https://company${member.id}.example.com`,
    businessNumberType: 'BUSINESS_REGISTRATION' as const,
    businessNumber: member.businessRegistrationNumber.replace(/\D/g, ''),
  };
  return HttpResponse.json(ok({ ...toCompanyMember(member), ...signupInfo, jobs }), {
    status: 200,
  });
});

/**
 * `changeGeneralMemberRole`(`PATCH /api/v1/admin/general-members/{userId}/role`).
 *
 * 스펙의 오류 셋 중 목이 가를 수 있는 것만 낸다 — 허용하지 않는 역할(400), 없는 회원(404), 탈퇴 회원(409).
 * 기업 회원과 자기 자신은 목 회원 목록에 없거나 가릴 방법이 없어 두지 않는다. 같은 역할을 보내면 그대로 200 이다.
 */
const changeGeneralMemberRoleHandler = http.patch(
  '*/api/v1/admin/general-members/:userId/role',
  async ({ params, request }) => {
    const body = (await request.json().catch(() => null)) as { role?: string } | null;
    const role = body?.role;
    if (role !== 'USER' && role !== 'MENTOR' && role !== 'ADMIN') {
      return HttpResponse.json(
        {
          status: 400,
          code: 'BAD_REQUEST',
          message: 'role 은 USER·MENTOR·ADMIN 중 하나여야 합니다.',
        },
        { status: 400 },
      );
    }
    const userId = Number(params.userId);
    const member = USER_MEMBER_FIXTURES.find((fixture) => fixture.id === userId);
    if (!member) {
      return HttpResponse.json(
        { status: 404, code: 'USER_NOT_FOUND', message: '회원을 찾을 수 없습니다.' },
        { status: 404 },
      );
    }
    if (member.status === 'WITHDRAWN') {
      return HttpResponse.json(
        {
          status: 409,
          code: 'WITHDRAWN_USER_ROLE_UNCHANGEABLE',
          message: '탈퇴한 회원의 역할은 바꿀 수 없습니다.',
        },
        { status: 409 },
      );
    }
    roleStore.set(userId, role);
    return HttpResponse.json(ok({}), { status: 200 });
  },
);

export const memberHandlers: HttpHandler[] = [
  listGeneralMembersHandler,
  changeGeneralMemberRoleHandler,
  getUserMemberHandler,
  listCompanyMembersHandler,
  getCompanyMemberHandler,
];
