import { http, HttpResponse, type HttpHandler } from 'msw';
import type { UserFeatureFlagResponse } from '../generated/user/models';

/**
 * 공개 기능 플래그 목록(`GET /api/v1/feature-flags`)의 목. key 와 켜짐 여부만 준다.
 *
 * 기본은 `ad_report_cost_efficiency`·`industry_trend_report_sale`·`job_card_education_level`·`company_hall` 이 켜짐이다. 앞의 것은 운영과 같이 켠다.
 * `ad_report_source_breakdown`(유입 경로별 표)은 운영 DB 에서 꺼진 채라 목도 꺼 둔다.
 * `industry_trend_report_sale` 은 운영에서 켜졌는지와 상관없이 목에서만 켠다. 웹 프리뷰가 목 모드라 이 키가 없으면 헤더 `산업 리포트` 메뉴 등
 * 리포트 진입점이 프리뷰에서 보이지 않는다. 운영은 목을 거치지 않아 영향이 없다.
 * 화면에서 다른 경우를 보려면 브라우저 콘솔에서 정한다.
 *
 *   localStorage.setItem('ogonggo-mock:feature-flags', '{"ad_report_cost_efficiency":false}')  // 끔
 *   localStorage.setItem('ogonggo-mock:feature-flags', '{"ad_report_source_breakdown":true}')   // 유입 경로별 표를 켬
 *   localStorage.setItem('ogonggo-mock:feature-flags', '{"job_card_education_level":false}')  // 목록 카드 학력 표기를 끔
 *   localStorage.setItem('ogonggo-mock:feature-flags:fail', '1')                                // 목록 요청이 500
 *   localStorage.setItem('ogonggo-mock:feature-flags', '{}')                                    // key 가 없음
 *
 * 지우면 기본으로 돌아간다. 어드민 목(`./admin/featureFlags.ts`)과 오리진이 달라 값을 나누지 않는다.
 */

const FLAGS_KEY = 'ogonggo-mock:feature-flags';
const FAIL_KEY = `${FLAGS_KEY}:fail`;

const read = (key: string): string | null => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const currentFlags = (): UserFeatureFlagResponse[] => {
  const raw = read(FLAGS_KEY);
  if (raw === null) {
    return [
      { key: 'ad_report_cost_efficiency', enabled: true },
      { key: 'ad_report_source_breakdown', enabled: false },
      { key: 'industry_trend_report_sale', enabled: true },
      // 목록 카드 학력 표기(2026-12-01 PRD F2). 운영은 꺼진 채로 시작하지만 웹 프리뷰에서 바로 보이도록 목에서는 켠다.
      { key: 'job_card_education_level', enabled: true },
      // 기업관(`company_hall`, 2026-12-23). 운영은 행을 꺼진 채로 넣지만 웹 프리뷰에서 보이도록 목에서는 켠다.
      { key: 'company_hall', enabled: true },
      // 대외활동(`activities`). 운영은 플래그가 꺼진 채로 시작하지만 웹 프리뷰(목 모드)에서 바로 보이도록 켠다.
      { key: 'activities', enabled: true },
      // 기업의 대외활동 등록과 광고(`activity_posts`). 백엔드 API 가 배포되기 전까지 운영은 꺼 둔다.
      { key: 'activity_posts', enabled: true },
    ];
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Object.entries(parsed).map(([key, enabled]) => ({ key, enabled }));
  } catch {
    return [];
  }
};

const listHandler = http.get('*/api/v1/feature-flags', () => {
  if (read(FAIL_KEY) === '1') {
    return HttpResponse.json(
      { status: 500, code: 'INTERNAL_SERVER_ERROR', message: '서버 오류' },
      { status: 500 },
    );
  }
  return HttpResponse.json(
    { status: 200, message: 'OK', data: { items: currentFlags() } },
    { status: 200 },
  );
});

export const featureFlagHandlers: HttpHandler[] = [listHandler];
