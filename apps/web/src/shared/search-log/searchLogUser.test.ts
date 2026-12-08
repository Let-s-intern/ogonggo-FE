import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSearchLogUser } from './searchLogUser';

test('일반 회원은 프로필 칸을 싣고 기업 회원 칸은 비운다', () => {
  // `MyAccountResponse` 그대로의 모양. 싣지 않는 값(휴대폰 번호, 알림 이메일, 이미지)이 섞여 있다.
  const account = {
    userId: 7,
    role: 'USER',
    status: 'ACTIVE',
    email: 'user@example.com',
    joinedAt: '2026-11-01T09:00:00',
    passwordChangeable: true,
    profile: {
      name: '김오공',
      nickname: '오공',
      phoneNum: '010-0000-0000',
      notificationEmail: 'notice@example.com',
      profileImageUrl: 'https://example.com/me.png',
      authProvider: 'KAKAO',
      university: '오공대학교',
      major: '컴퓨터공학',
      grade: 'FOURTH',
      wishField: 'IT',
      wishJob: '백엔드',
      wishIndustry: '플랫폼',
      wishEmploymentType: 'INTERN',
      wishCompany: '토스',
    },
  };
  const user = toSearchLogUser(account);
  assert.deepEqual(user, {
    user_id: 7,
    role: 'USER',
    status: 'ACTIVE',
    joined_at: '2026-11-01T09:00:00',
    name: '김오공',
    nickname: '오공',
    email: 'user@example.com',
    auth_provider: 'KAKAO',
    university: '오공대학교',
    major: '컴퓨터공학',
    grade: 'FOURTH',
    wish_field: 'IT',
    wish_job: '백엔드',
    wish_industry: '플랫폼',
    wish_employment_type: 'INTERN',
    wish_company: '토스',
    organization_name: null,
    company_type: null,
    employee_count_range: null,
    industry: null,
    manager_duty: null,
  });
  const sent = JSON.stringify(user);
  for (const hidden of ['010-0000-0000', 'notice@example.com', 'me.png']) {
    assert.equal(sent.includes(hidden), false, hidden);
  }
});

test('기업 회원은 기업 칸만 싣고 연락처, 사업자번호, 주소, 담당자 이름, 이메일은 싣지 않는다', () => {
  const account = {
    userId: 9,
    role: 'COMPANY',
    status: 'ACTIVE',
    email: 'hr@company.example',
    joinedAt: '2026-10-01T09:00:00',
    passwordChangeable: true,
    companyProfile: {
      organizationName: '오공컴퍼니',
      managerName: '박담당',
      managerPhone: '02-000-0000',
      notificationEmail: 'notice@company.example',
      businessNumber: '1234567890',
      address: '서울시 어딘가',
      homepageUrl: 'https://company.example',
      logoUrl: 'https://company.example/logo.png',
      companyType: 'STARTUP',
      employeeCountRange: 'RANGE_10_49',
      industry: 'IT',
      managerDuty: 'HR',
    },
  };
  const user = toSearchLogUser(account);
  assert.equal(user.organization_name, '오공컴퍼니');
  assert.equal(user.company_type, 'STARTUP');
  assert.equal(user.employee_count_range, 'RANGE_10_49');
  assert.equal(user.industry, 'IT');
  assert.equal(user.manager_duty, 'HR');
  assert.equal(user.email, null);
  assert.equal(user.name, null);
  const sent = JSON.stringify(user);
  for (const hidden of [
    '박담당',
    '02-000-0000',
    'hr@company.example',
    'notice@company.example',
    '1234567890',
    '서울시',
    'company.example',
  ]) {
    assert.equal(sent.includes(hidden), false, hidden);
  }
});
