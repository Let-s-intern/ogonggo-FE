import type {
  AdminCompanyJobNameConflictResponse,
  AdminCompanyJobNameCreateRequest,
  AdminCompanyJobNameCreateResponse,
  AdminCompanyJobNamesResponse,
  AdminJobCompanyResponse,
  AdminJobCompanyUpdateRequest,
  AdminUnmatchedJobCompanyNameResponse,
} from '@ogonggo/api/src/mocks/admin/companyJobNames';
import { adminDelete, adminGet, adminWrite, type PageResponse } from '@/shared/api/adminClient';

/*
 * 기업관 회사와 공고 회사명 연결의 어드민 호출(명세 `.claude/tasks/todo/api-spec-company-job-link.md` 6장, A1~A5).
 *
 * 백엔드 배포 전이라 MSW 목(`@ogonggo/api/src/mocks/admin/companyJobNames`)에만 있고 타입도 그 목 파일의 코드젠 전
 * 타입을 쓴다. 백엔드 배포·코드젠 뒤 생성 타입과 생성 함수로 옮긴다. 이 호출을 쓰는 화면은 아직 없다.
 */

export type CompanyJobNames = AdminCompanyJobNamesResponse;
export type CompanyJobNameInput = AdminCompanyJobNameCreateRequest;
export type CreatedCompanyJobName = AdminCompanyJobNameCreateResponse;
/** A2 의 409 본문. `HttpError.body` 를 JSON 으로 읽으면 이 모양이다. */
export type CompanyJobNameConflict = AdminCompanyJobNameConflictResponse;
export type UnmatchedJobCompanyName = AdminUnmatchedJobCompanyNameResponse;
export type JobCompanyInput = AdminJobCompanyUpdateRequest;
export type JobCompany = AdminJobCompanyResponse;

const jobNamesPath = (companyId: number) =>
  `/api/v1/admin/companies/${companyId}/job-company-names`;

/** A1. 회사별 공고 회사명(별칭). */
export function fetchCompanyJobNames(companyId: number) {
  return adminGet<CompanyJobNames>(jobNamesPath(companyId));
}

/** A2. 별칭 추가. 다른 회사 별칭과 겹치면 409, 이 회사 이름·법인명과 같으면 400 으로 던진다. */
export function addCompanyJobName(companyId: number, input: CompanyJobNameInput) {
  return adminWrite<CreatedCompanyJobName>('POST', jobNamesPath(companyId), input);
}

/** A3. 별칭 삭제. */
export function deleteCompanyJobName(companyId: number, id: number) {
  return adminDelete(`${jobNamesPath(companyId)}/${id}`);
}

/** A4. 어느 회사에도 연결되지 않은 공고 회사명. 공고 수 많은 순이다. */
export function fetchUnmatchedJobCompanyNames(params: {
  keyword?: string;
  page?: number;
  size?: number;
}) {
  return adminGet<PageResponse<UnmatchedJobCompanyName>>(
    '/api/v1/admin/company-job-names/unmatched',
    params,
  );
}

/** A5. 공고 한 건의 회사 직접 지정(`companyId`, null 이면 연결 없음으로 고정)과 해제(`unlock: true`). */
export function updateJobCompany(jobId: number, input: JobCompanyInput) {
  return adminWrite<JobCompany>('PATCH', `/api/v1/admin/jobs/${jobId}/company`, input);
}
