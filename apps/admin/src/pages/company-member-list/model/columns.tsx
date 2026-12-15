import { useState } from 'react';
import type { DataTableColumn } from '@ogonggo/ui';
import type { AdminCompanyMemberResponse } from '@ogonggo/api/src/admin';
import { businessNumberOf, labelOrDash } from '@/entities/member/model/companySignupInfo';
import { MemberStatusBadge } from '@/shared/config/labels';
import { formatDate, formatDateTime } from '@/shared/lib/format';

/** 숨기기 창에 이름이 적히는 칸. 머리줄도 그 이름이다. */
export interface MemberColumn extends DataTableColumn<AdminCompanyMemberResponse> {
  header: string;
  /** 처음에는 숨긴다. 칸 고르기 창에서 켤 수 있다. */
  defaultHidden?: boolean;
  /** 숨길 수 없다. 표의 첫 열이라 가로 스크롤에도 남는다. */
  fixed?: boolean;
}

/** 응답에 없는 값은 `-` 로 둔다. 서버는 빈 값을 `null` 로 보낸다. */
const orDash = (value: string | null | undefined) => value ?? '-';

/**
 * 긴 글 칸. 가로 스크롤 표(`wide`)는 내용 폭으로 늘어나므로 폭을 정한 상자에 담아야 줄이 바뀐다.
 */
function WrapBox({ className, children }: { className: string; children: string }) {
  return <div className={`${className} break-words whitespace-normal`}>{children}</div>;
}

/**
 * 비즈니스 회원 목록의 칸. 목록 응답(`AdminCompanyMemberResponse`)의 값을 하나씩 고를 수 있게 나눈다. 순서는 이
 * 배열 순서로 고정이다. 로고 주소(`logoUrl`)는 글자로 볼 일이 없어 칸으로 두지 않는다.
 *
 * 기본으로 보이는 칸은 칸 고르기를 넣기 전 목록과 같은 정보다. 가입 때 받은 기업·담당자 정보(LC-3526)와 마케팅 수신
 * 동의(LC-3727)는 기본으로 숨기고, 행을 눌러 여는 창에도 그대로 있다. 그 전에 가입한 회원은 값이 없어 `-` 다.
 */
export const MEMBER_COLUMNS: MemberColumn[] = [
  { key: 'userId', header: 'ID', width: 'w-20', fixed: true, render: (row) => row.userId },
  { key: 'organizationName', header: '회사명', render: (row) => orDash(row.organizationName) },
  { key: 'email', header: '계정 이메일', render: (row) => orDash(row.email) },
  {
    key: 'notificationEmail',
    header: '알림 이메일',
    render: (row) => orDash(row.notificationEmail),
  },
  { key: 'managerName', header: '담당자', render: (row) => orDash(row.managerName) },
  { key: 'managerPhone', header: '담당자 연락처', render: (row) => orDash(row.managerPhone) },
  {
    key: 'status',
    header: '상태',
    width: 'w-24',
    render: (row) => <MemberStatusBadge value={row.status} />,
  },
  { key: 'joinedAt', header: '가입일', width: 'w-32', render: (row) => formatDate(row.joinedAt) },
  {
    key: 'withdrawnAt',
    header: '탈퇴일',
    width: 'w-32',
    defaultHidden: true,
    render: (row) => formatDate(row.withdrawnAt),
  },
  {
    key: 'businessNumber',
    header: '사업자 번호',
    defaultHidden: true,
    render: (row) => businessNumberOf(row),
  },
  {
    key: 'companyType',
    header: '기업 형태',
    defaultHidden: true,
    render: (row) => labelOrDash('CompanyType', row.companyType),
  },
  {
    key: 'employeeCountRange',
    header: '직원 수',
    defaultHidden: true,
    render: (row) => labelOrDash('CompanyEmployeeCountRange', row.employeeCountRange),
  },
  { key: 'industry', header: '산업', defaultHidden: true, render: (row) => orDash(row.industry) },
  {
    key: 'address',
    header: '주소',
    defaultHidden: true,
    render: (row) => <WrapBox className="w-64">{orDash(row.address)}</WrapBox>,
  },
  {
    key: 'homepageUrl',
    header: '홈페이지',
    defaultHidden: true,
    render: (row) =>
      row.homepageUrl ? (
        <div className="w-56 break-all whitespace-normal">
          {/* 링크를 누르면 행 창은 열지 않고 홈페이지만 연다. */}
          <a
            href={row.homepageUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="text-blue-600 hover:underline"
          >
            {row.homepageUrl}
          </a>
        </div>
      ) : (
        '-'
      ),
  },
  {
    key: 'managerTitle',
    header: '직책',
    defaultHidden: true,
    render: (row) => orDash(row.managerTitle),
  },
  {
    key: 'managerDuty',
    header: '담당 업무',
    defaultHidden: true,
    render: (row) => labelOrDash('CompanyManagerDuty', row.managerDuty),
  },
  {
    key: 'recommender',
    header: '추천인',
    defaultHidden: true,
    render: (row) => <WrapBox className="w-48">{orDash(row.recommender)}</WrapBox>,
  },
  {
    key: 'marketingAgreed',
    header: '마케팅 수신 동의',
    defaultHidden: true,
    // 동의만 체크로 보인다. 거부와 묻기 전 가입(null)은 빈 상자다. 둘을 가르려면 행을 눌러 여는 창을 본다.
    render: (row) => (
      <input
        type="checkbox"
        checked={row.marketingAgreed === true}
        readOnly
        tabIndex={-1}
        aria-label={row.marketingAgreed === true ? '동의' : '동의 안 함'}
        className="pointer-events-none size-4 align-middle accent-blue-600"
      />
    ),
  },
  {
    key: 'marketingAgreedAt',
    header: '동의 시각',
    defaultHidden: true,
    render: (row) => formatDateTime(row.marketingAgreedAt),
  },
];

/**
 * 기본에서 바뀐 것만 담은 칸 고르기. `shown` 은 기본으로 숨긴 칸 중 켠 것, `hidden` 은 기본으로 보이는 칸 중 끈 것이다.
 * 고른 칸 목록을 통째로 두지 않아서, 나중에 칸이 더해져도 그 칸은 기본값을 따른다.
 */
export interface ColumnChoice {
  shown: string[];
  hidden: string[];
}

export const DEFAULT_CHOICE: ColumnChoice = { shown: [], hidden: [] };

/** 이 브라우저에 남기는 키. 팀이 같이 보는 서버 보기가 아니라 운영자마다 따로다. */
export const COLUMN_STORAGE_KEY = 'ogonggo.admin.companyMemberColumns';

export function isShown(column: MemberColumn, choice: ColumnChoice): boolean {
  if (column.fixed) return true;
  return column.defaultHidden
    ? choice.shown.includes(column.key)
    : !choice.hidden.includes(column.key);
}

export function setShown(choice: ColumnChoice, column: MemberColumn, show: boolean): ColumnChoice {
  const shown = choice.shown.filter((key) => key !== column.key);
  const hidden = choice.hidden.filter((key) => key !== column.key);
  if (column.fixed) return { shown, hidden };
  if (show && column.defaultHidden) shown.push(column.key);
  if (!show && !column.defaultHidden) hidden.push(column.key);
  return { shown, hidden };
}

export const isCustomized = (choice: ColumnChoice) =>
  choice.shown.length > 0 || choice.hidden.length > 0;

/**
 * 저장된 글을 칸 고르기로 읽는다. 깨진 값이면 기본값이다. 지금 없는 칸, 숨길 수 없는 칸, 기본과 같은 값은 버린다 — 남겨
 * 두면 바뀐 게 없는데도 `기본값으로` 가 보인다.
 */
export function parseChoice(raw: string | null, columns: MemberColumn[]): ColumnChoice {
  if (!raw) return DEFAULT_CHOICE;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_CHOICE;
  }
  if (typeof value !== 'object' || value === null) return DEFAULT_CHOICE;
  const keysOf = (list: unknown, defaultHidden: boolean) => {
    if (!Array.isArray(list)) return [];
    return columns
      .filter(
        (column) =>
          !column.fixed && !!column.defaultHidden === defaultHidden && list.includes(column.key),
      )
      .map((column) => column.key);
  };
  const record = value as Record<string, unknown>;
  return { shown: keysOf(record.shown, true), hidden: keysOf(record.hidden, false) };
}

/**
 * 칸 고르기와 그 저장. 저장소를 못 쓰는 환경(사생활 보호 창 등)에서는 기억하지 않을 뿐 이번 화면에서는 바뀐다.
 */
export function useColumnChoice(): [ColumnChoice, (choice: ColumnChoice) => void] {
  const [choice, setChoice] = useState(() => {
    try {
      return parseChoice(localStorage.getItem(COLUMN_STORAGE_KEY), MEMBER_COLUMNS);
    } catch {
      return DEFAULT_CHOICE;
    }
  });
  const update = (next: ColumnChoice) => {
    setChoice(next);
    try {
      if (isCustomized(next)) {
        localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(COLUMN_STORAGE_KEY);
      }
    } catch {
      // 기억하지 못해도 이번 화면의 칸은 바뀐다.
    }
  };
  return [choice, update];
}
