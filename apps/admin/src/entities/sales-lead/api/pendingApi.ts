import { httpClient } from '@ogonggo/api';
import type { PageInfo } from '@ogonggo/api/src/admin';

/**
 * 백엔드 LC-3707(Push 7)이 더하는 API 를 codegen 전까지 손으로 부른다. 이 파일 하나에 모아 두고, 백엔드가 배포되면
 * codegen 으로 받은 생성 함수·타입으로 바꾸고 이 파일을 지운다(Push 9).
 *
 * 이 글을 쓸 때 백엔드 코드에 이 API 가 아직 없었다. 경로와 이름은 PRD 목표 9·10 과 Push 7 task 파일을 따른 가정이다
 * (`.claude/tasks/memos/sales-detail-inline-edit-fe.md` Push 8 절). task 파일이 정한 것은 `duplicatePolicy`
 * (`SKIP`·`OVERWRITE`·`CREATE`)와 `similarSalesLeadId` 뿐이다. 목(`packages/api/src/mocks/admin/salesLeads.ts`)도 같은 가정으로
 * 만들었다.
 */

/** 봉투(`{ status, message, data }`)의 `data`. `httpClient` 는 봉투를 그대로 돌려주고 실패는 던진다(`unwrapData` 와 같다). */
async function dataOf<T>(request: Promise<{ data: T }>): Promise<T> {
  return (await request).data;
}

/** CSV 가져오기에서 이미 있는 사람과 같은 행을 어떻게 할지. 보내지 않으면 서버는 `SKIP` 이다. */
export type SalesLeadCsvDuplicatePolicy = 'SKIP' | 'OVERWRITE' | 'CREATE';

/** CSV 가져오기 결과(가정). 지금 서버는 `createdCount`·`skippedCount` 만 주므로 나머지는 없을 수 있다. */
export interface SalesLeadCsvImportResult {
  createdCount: number;
  overwrittenCount?: number | null;
  skippedCount: number;
  /** 건너뛴 행 번호. 헤더가 1행이다. */
  skippedRowNumbers?: number[] | null;
}

/**
 * CSV 가져오기(`POST /api/v1/admin/sales-leads/csv-import`, multipart). 파일과 함께 `duplicatePolicy` 칸을 보낸다(가정).
 * 지금 서버는 모르는 칸을 무시하고 예전처럼 동작한다.
 */
export function importSalesLeadCsvWithPolicy(
  file: File,
  duplicatePolicy: SalesLeadCsvDuplicatePolicy,
) {
  const body = new FormData();
  body.append('file', file);
  body.append('duplicatePolicy', duplicatePolicy);
  return dataOf(
    httpClient<{ data: SalesLeadCsvImportResult }>('/api/v1/admin/sales-leads/csv-import', {
      method: 'POST',
      body,
    }),
  );
}

/** 리드·고객사 행과 연결되지 않은 가입 상태 비즈니스 회원 한 명(가정). 칸 이름은 비즈니스 회원 목록 응답과 같게 두었다. */
export interface UnlinkedCompanyMember {
  userId: number;
  /** 로그인 이메일 */
  email?: string | null;
  notificationEmail?: string | null;
  organizationName?: string | null;
  managerName?: string | null;
  managerTitle?: string | null;
  managerPhone?: string | null;
  joinedAt: string;
  /** 연결은 안 됐지만 같은 사람으로 보이는 리드·고객사 행. 일괄 추가하면 새로 만들지 않고 이 행에 잇는다. */
  similarSalesLeadId?: number | null;
}

export interface UnlinkedCompanyMemberPage {
  items: UnlinkedCompanyMember[];
  pageInfo: PageInfo;
}

/** 리드에 없는 비즈니스 회원 목록(`GET /api/v1/admin/sales-leads/unlinked-company-members`, 가정). */
export function listUnlinkedCompanyMembers(params: {
  keyword?: string;
  page: number;
  size: number;
}) {
  const query = new URLSearchParams({ page: String(params.page), size: String(params.size) });
  if (params.keyword) query.set('keyword', params.keyword);
  return dataOf(
    httpClient<{ data: UnlinkedCompanyMemberPage }>(
      `/api/v1/admin/sales-leads/unlinked-company-members?${query}`,
    ),
  );
}

/** 한 번에 보낼 수 있는 회원 수(서버 한도, 가정). */
export const MAX_MEMBERS_PER_REQUEST = 500;

/** 회원 일괄 추가 결과(가정). 만든 수, 비슷한 행에 연결만 한 수, 이미 연결됐거나 없어서 건너뛴 수. */
export interface CompanyMembersToSalesLeadsResult {
  createdCount: number;
  linkedCount: number;
  skippedCount: number;
}

/** 회원 여러 명으로 리드를 만들고 연결한다(`POST /api/v1/admin/sales-leads/company-members`, 가정). 500명까지. */
export function addSalesLeadsFromCompanyMembers(userIds: number[]) {
  return dataOf(
    httpClient<{ data: CompanyMembersToSalesLeadsResult }>(
      '/api/v1/admin/sales-leads/company-members',
      { method: 'POST', body: JSON.stringify({ userIds }) },
    ),
  );
}
