import { http, HttpResponse, type HttpHandler } from 'msw';
import { localDateTime } from '../fixtures/admin-notice';
import {
  ADMIN_JOB_FIXTURES,
  recruitmentStatusOf,
  registeredAtFor,
} from '../fixtures/admin-content';
import {
  COMPANY_FIXTURES,
  COMPANY_JOB_NAMES,
  LOCKED_JOB_COMPANY,
  buildCompanyNameIndex,
  companyIdOfJob,
  matchedCompanyKey,
  normalizeCompanyName,
} from '../fixtures/company';
import { JOB_FIXTURES } from '../fixtures/job';
import type { AddAdminCompanyJobNameRequest } from '../../generated/admin/models/addAdminCompanyJobNameRequest';
import type { AdminCompanyJobNameAddResponse } from '../../generated/admin/models/adminCompanyJobNameAddResponse';
import type { AdminCompanyJobNameItemResponse } from '../../generated/admin/models/adminCompanyJobNameItemResponse';
import type { AdminCompanyJobNamesResponse } from '../../generated/admin/models/adminCompanyJobNamesResponse';
import type { AdminCompanyResponse } from '../../generated/admin/models/adminCompanyResponse';
import type { AdminJobCompanyResponse } from '../../generated/admin/models/adminJobCompanyResponse';
import type { AdminUnmatchedJobCompanyNameResponse } from '../../generated/admin/models/adminUnmatchedJobCompanyNameResponse';
import type { AssignAdminJobsCompanyRequest } from '../../generated/admin/models/assignAdminJobsCompanyRequest';
import type { ChangeAdminJobCompanyRequest } from '../../generated/admin/models/changeAdminJobCompanyRequest';
import { matches, notFound, ok, paginate, readPaging, serverNull } from './paging';

/*
 * 기업관 회사와 공고 연결의 어드민 API 목(BE `docs/prd/2026-12-25-company-job-link.md` 7.2). 타입은 코드젠으로 생성한 것을 쓴다.
 *
 * 별칭과 직접 지정은 `../fixtures/company.ts` 의 메모리 저장소에 남는다. 추가·삭제·지정은 이어지는 조회에 바로 보이고,
 * 다시 띄우면 처음 값으로 돌아간다.
 */

const NAME_MAX_LENGTH = 150;
const SAMPLE_TITLE_COUNT = 3;

function error(status: number, code: string, message: string) {
  return HttpResponse.json({ status, code, message }, { status });
}

const companyNotFound = () =>
  HttpResponse.json(notFound('기업을 찾을 수 없습니다.'), { status: 404 });

const findCompany = (raw: unknown) =>
  COMPANY_FIXTURES.find((company) => company.companyId === Number(raw));

/** 지금 사전으로 이 회사에 연결된 공고 id. */
const linkedJobIds = (companyId: number): Set<number> => {
  const index = buildCompanyNameIndex();
  return new Set(
    JOB_FIXTURES.filter((job) => companyIdOfJob(index, job) === companyId).map((job) => job.id),
  );
};

const toItem = (
  alias: (typeof COMPANY_JOB_NAMES)[number],
  index: ReadonlyMap<string, number>,
): AdminCompanyJobNameItemResponse => {
  const key = normalizeCompanyName(alias.name);
  return {
    id: alias.id,
    name: alias.name,
    note: serverNull(alias.note),
    linkedJobCount: JOB_FIXTURES.filter(
      (job) =>
        !LOCKED_JOB_COMPANY.has(job.id) &&
        matchedCompanyKey(index, job.companyName, job.title) === key,
    ).length,
    createdAt: alias.createdAt,
  };
};

const JOB_NAMES_PATH = '*/api/v1/admin/companies/:companyId/job-company-names';

/** A1. 회사별 별칭. 등록 순서(id 오름차순)다. */
const listJobNamesHandler = http.get(JOB_NAMES_PATH, ({ params }) => {
  const company = findCompany(params.companyId);
  if (!company) {
    return companyNotFound();
  }
  const index = buildCompanyNameIndex();
  const data: AdminCompanyJobNamesResponse = {
    companyId: company.companyId,
    name: company.name,
    legalName: serverNull(company.legalName),
    items: COMPANY_JOB_NAMES.filter((alias) => alias.companyId === company.companyId)
      .sort((a, b) => a.id - b.id)
      .map((alias) => toItem(alias, index)),
  };
  return HttpResponse.json(ok(data), { status: 200 });
});

/**
 * A2. 별칭 추가. 그 이름이 이미 이 회사로 이어지면 400, 어느 회사든 이미 별칭으로 있으면 409 다(`normalized_name` UNIQUE).
 * 두 회사가 같은 이름을 쓰면 사전에서 빠지므로, 그 이름은 별칭으로 어느 회사인지 정할 수 있다. 409 본문은 공통 오류 형식이다. 저장하면 사전이 바로 바뀌어 그 이름의 공고가 이 회사로 옮겨진다.
 */
const createJobNameHandler = http.post(JOB_NAMES_PATH, async ({ params, request }) => {
  const company = findCompany(params.companyId);
  if (!company) {
    return companyNotFound();
  }
  const body = (await request
    .json()
    .catch(() => null)) as Partial<AddAdminCompanyJobNameRequest> | null;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const key = normalizeCompanyName(name);
  if (!key || name.length > NAME_MAX_LENGTH) {
    return error(400, 'BAD_REQUEST', `[name] 1자 이상 ${NAME_MAX_LENGTH}자 이하로 입력해 주세요.`);
  }
  if (buildCompanyNameIndex().get(key) === company.companyId) {
    return error(400, 'BAD_REQUEST', '이 회사의 이름이나 법인명과 같아 이미 연결됩니다.');
  }
  const duplicated = COMPANY_JOB_NAMES.find((alias) => normalizeCompanyName(alias.name) === key);
  if (duplicated) {
    const owner = findCompany(duplicated.companyId);
    return error(
      409,
      'COMPANY_JOB_NAME_DUPLICATED',
      `이미 ${owner?.name ?? duplicated.companyId} 의 공고 회사명으로 등록된 이름입니다.`,
    );
  }

  const before = linkedJobIds(company.companyId);
  const alias = {
    id: Math.max(0, ...COMPANY_JOB_NAMES.map((entry) => entry.id)) + 1,
    companyId: company.companyId,
    name,
    note: typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : undefined,
    createdAt: localDateTime(new Date()),
  };
  COMPANY_JOB_NAMES.push(alias);
  const after = linkedJobIds(company.companyId);

  const data: AdminCompanyJobNameAddResponse = {
    ...toItem(alias, buildCompanyNameIndex()),
    newlyLinkedJobCount: [...after].filter((id) => !before.has(id)).length,
  };
  return HttpResponse.json({ status: 201, message: 'Created', data }, { status: 201 });
});

/** A3. 별칭 삭제. 그 이름의 공고는 규칙대로 다시 정해진다(직접 지정한 공고는 그대로). 응답은 지운 id 다. */
const deleteJobNameHandler = http.delete(`${JOB_NAMES_PATH}/:id`, ({ params }) => {
  const position = COMPANY_JOB_NAMES.findIndex(
    (alias) => alias.id === Number(params.id) && alias.companyId === Number(params.companyId),
  );
  if (position < 0) {
    return HttpResponse.json(notFound('공고 회사명을 찾을 수 없습니다.'), { status: 404 });
  }
  const [removed] = COMPANY_JOB_NAMES.splice(position, 1);
  return HttpResponse.json(ok({ id: removed!.id }), { status: 200 });
});

/**
 * A4. 어느 회사에도 연결되지 않은 공고 회사명. 공고 수 많은 순, 같으면 이름순이다. `keyword` 는 회사명 부분 일치다.
 */
const listUnmatchedHandler = http.get(
  '*/api/v1/admin/company-job-names/unmatched',
  ({ request }) => {
    const url = new URL(request.url);
    const { page, size } = readPaging(url);
    const keyword = url.searchParams.get('keyword') ?? '';
    const index = buildCompanyNameIndex();

    const groups = new Map<string, typeof JOB_FIXTURES>();
    for (const job of JOB_FIXTURES) {
      if (LOCKED_JOB_COMPANY.has(job.id) || companyIdOfJob(index, job) !== undefined) {
        continue;
      }
      groups.set(job.companyName, [...(groups.get(job.companyName) ?? []), job]);
    }

    const all: AdminUnmatchedJobCompanyNameResponse[] = [...groups.entries()]
      .filter(([companyName]) => !keyword || matches(companyName, keyword))
      .map(([companyName, jobs]) => ({
        companyName,
        jobCount: jobs.length,
        recruitingJobCount: jobs.filter(
          (job) =>
            recruitmentStatusOf({
              closedAt: job.closedAt,
              recruitmentEndAt: job.recruitmentEndAt,
              alwaysOpen: job.recruitmentType === 'ALWAYS_OPEN',
            }) === 'RECRUITING',
        ).length,
        sampleTitles: [...jobs]
          .sort((a, b) => Date.parse(registeredAtFor(b.id)) - Date.parse(registeredAtFor(a.id)))
          .slice(0, SAMPLE_TITLE_COUNT)
          .map((job) => job.title),
      }))
      .sort((a, b) => b.jobCount - a.jobCount || a.companyName.localeCompare(b.companyName));

    return HttpResponse.json(ok(paginate(all, page, size)), { status: 200 });
  },
);

/** A5. 공고 한 건의 회사 직접 지정과 해제. 없는 공고·회사는 404 다. */
const updateJobCompanyHandler = http.patch(
  '*/api/v1/admin/jobs/:jobId/company',
  async ({ params, request }) => {
    const jobId = Number(params.jobId);
    const job = JOB_FIXTURES.find((fixture) => fixture.id === jobId);
    if (!job) {
      return error(404, 'JOB_NOT_FOUND', '채용공고를 찾을 수 없습니다.');
    }
    const body = (await request
      .json()
      .catch(() => null)) as Partial<ChangeAdminJobCompanyRequest> | null;

    if (body?.unlock === true) {
      LOCKED_JOB_COMPANY.delete(jobId);
    } else if (body?.companyId === null) {
      LOCKED_JOB_COMPANY.set(jobId, null);
    } else if (typeof body?.companyId === 'number') {
      if (!findCompany(body.companyId)) {
        return companyNotFound();
      }
      LOCKED_JOB_COMPANY.set(jobId, body.companyId);
    } else {
      return error(400, 'BAD_REQUEST', 'companyId(숫자나 null) 또는 unlock: true 를 보내 주세요.');
    }

    const data: AdminJobCompanyResponse = {
      jobId,
      companyId: serverNull(companyIdOfJob(buildCompanyNameIndex(), job)),
      locked: LOCKED_JOB_COMPANY.has(jobId),
    };
    return HttpResponse.json(ok(data), { status: 200 });
  },
);

/**
 * 공고 여러 건의 회사를 한 번에 지정한다. `companyId` 가 null 이면 연결 안 함으로 고정한다. 없는 공고·회사가 하나라도
 * 있으면 아무것도 바꾸지 않는다. 응답 본문은 없다(204).
 */
const assignJobsCompanyHandler = http.patch('*/api/v1/admin/jobs/company', async ({ request }) => {
  const body = (await request
    .json()
    .catch(() => null)) as Partial<AssignAdminJobsCompanyRequest> | null;
  const ids = Array.isArray(body?.ids) ? body.ids : [];
  if (ids.length === 0) {
    return error(400, 'BAD_REQUEST', '[ids] 공고를 한 건 이상 골라 주세요.');
  }
  if (ids.some((id) => !ADMIN_JOB_FIXTURES.some((job) => job.id === id))) {
    return error(404, 'JOB_NOT_FOUND', '채용공고를 찾을 수 없습니다.');
  }
  const companyId = body?.companyId ?? null;
  if (companyId !== null && !findCompany(companyId)) {
    return companyNotFound();
  }
  for (const id of ids) {
    LOCKED_JOB_COMPANY.set(id, companyId);
  }
  return new HttpResponse(null, { status: 204 });
});

/** 연결할 회사 검색. 이름·법인명·별칭을 정리한 값에서 부분 일치로 찾는다. 회사 id 오름차순이다. */
const listCompaniesHandler = http.get('*/api/v1/admin/companies', ({ request }) => {
  const url = new URL(request.url);
  const { page, size } = readPaging(url);
  const keyword = normalizeCompanyName(url.searchParams.get('keyword') ?? '');
  const all: AdminCompanyResponse[] = COMPANY_FIXTURES.filter((company) => {
    if (!keyword) {
      return true;
    }
    return [
      company.name,
      company.legalName ?? '',
      ...COMPANY_JOB_NAMES.filter((alias) => alias.companyId === company.companyId).map(
        (alias) => alias.name,
      ),
    ].some((name) => normalizeCompanyName(name).includes(keyword));
  })
    .sort((a, b) => a.companyId - b.companyId)
    .map((company) => ({
      companyId: company.companyId,
      name: company.name,
      legalName: serverNull(company.legalName),
      linkedJobCount: linkedJobIds(company.companyId).size,
    }));
  return HttpResponse.json(ok(paginate(all, page, size)), { status: 200 });
});

export const companyJobNameHandlers: HttpHandler[] = [
  assignJobsCompanyHandler,
  listCompaniesHandler,
  listJobNamesHandler,
  createJobNameHandler,
  deleteJobNameHandler,
  listUnmatchedHandler,
  updateJobCompanyHandler,
];
