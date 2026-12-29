import { http, HttpResponse, type HttpHandler } from 'msw';
import type { AdminWork24WorkStudyCollectionResponse } from '../../generated/admin/models';
import { ok } from './paging';

/**
 * 고용24 일학습병행 수집 핸들러. 백엔드 `AdminWork24WorkStudyCollectionApi` 를 흉내 낸다.
 *
 * `PUT` 은 `enabled` 가 참·거짓이 아니면 400 `BAD_REQUEST` 다. 값은 모듈 안에 있어 목을 다시 띄우면 켜짐으로 돌아간다.
 */
const current: AdminWork24WorkStudyCollectionResponse = { enabled: true };

const PATH = '*/api/v1/admin/work24-work-study-collection';

const getHandler = http.get(PATH, () => HttpResponse.json(ok(current), { status: 200 }));

const replaceHandler = http.put(PATH, async ({ request }) => {
  const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== 'boolean') {
    return HttpResponse.json(
      { status: 400, code: 'BAD_REQUEST', message: 'enabled가 올바르지 않습니다.' },
      { status: 400 },
    );
  }
  current.enabled = body.enabled;
  return HttpResponse.json(ok(current), { status: 200 });
});

export const work24WorkStudyCollectionHandlers: HttpHandler[] = [getHandler, replaceHandler];
