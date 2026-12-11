import type { NextConfig } from 'next';

// 로컬 user API 는 임시로 18080 이다(8080 을 로컬 렛츠커리어 서버가 쓴다). 기본값은 두고 dev 스크립트가 넘긴다.
const USER_API_ORIGIN = process.env.OGONGGO_USER_API_ORIGIN ?? 'http://localhost:8080';

// 일반 회원 가입·로그인이 부르는 렛츠커리어 API. 값이 없으면(목 실행 등) rewrite 를 만들지 않는다.
// `undefined/api/...` 를 목적지로 넣으면 Next 가 설정 오류를 내며 뜨지 못한다.
const LETSCAREER_API_ORIGIN = process.env.NEXT_PUBLIC_LETSCAREER_API_ORIGIN;

// PostHog 이벤트를 같은 오리진의 `/ingest` 로 받아 넘긴다(`src/shared/analytics/posthog.ts`). 광고 차단기가
// PostHog 주소를 막아 이벤트가 빠지는 것을 줄인다. 키가 없는 배포에는 경로를 만들지 않는다.
const POSTHOG_ENABLED = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
const POSTHOG_REGION = process.env.NEXT_PUBLIC_POSTHOG_REGION === 'eu' ? 'eu' : 'us';

// 비즈 오공고 주소. `src/shared/api/bizHandoff.ts` 의 `BIZ_ORIGIN` 과 같은 규칙이다.
const BIZ_ORIGIN = process.env.NEXT_PUBLIC_BIZ_ORIGIN || 'https://biz.ogonggo.co.kr';

const nextConfig: NextConfig = {
  transpilePackages: ['@ogonggo/ui', '@ogonggo/api'],
  // posthog-js 는 `/ingest/e/` 처럼 뒤에 `/` 를 붙여 보낸다. 이 옵션이 없으면 Next 가 요청마다 308 로 `/` 를
  // 떼는 주소로 돌려보내 한 번 더 오간다. 다른 경로의 리다이렉트는 `src/proxy.ts` 의 `trailingSlashRedirect` 가 이어 한다.
  skipTrailingSlashRedirect: true,
  // 목데이터 여부를 브라우저에도 알린다(`src/shared/config/mocks.ts`). 서버는 그대로
  // `OGONGGO_USE_MOCKS` 를 읽고, 브라우저는 빌드 때 박힌 이 값을 본다.
  env: { NEXT_PUBLIC_OGONGGO_USE_MOCKS: process.env.OGONGGO_USE_MOCKS ?? '' },
  // 기업 회원 화면은 비즈 오공고(`apps/business`)로 옮겨 웹에서 지웠다. 예전 주소는 비즈의 같은 화면으로 보낸다.
  // 쿼리(UTM)는 Next 가 그대로 넘긴다. `permanent` 라 308 이다.
  async redirects() {
    return [
      {
        source: '/mypage/company/:path*',
        destination: `${BIZ_ORIGIN}/mypage/company/:path*`,
        permanent: true,
      },
      { source: '/signup/company', destination: `${BIZ_ORIGIN}/signup`, permanent: true },
      { source: '/biz', destination: `${BIZ_ORIGIN}/free-promotion`, permanent: true },
    ];
  },
  // Same-origin from the browser avoids CORS and keeps packages/api free of
  // any base-URL config — see packages/api/src/lib/http-client.ts.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${USER_API_ORIGIN}/api/:path*` },
      // 오공고의 `/api/**` 와 겹치지 않게 접두사를 따로 둔다. 같은 오리진으로 부르니 렛츠커리어 CORS 설정이
      // 필요 없다. 소셜 로그인은 페이지 이동이라 이 경로를 쓰지 않고 렛츠커리어 주소로 바로 간다.
      ...(LETSCAREER_API_ORIGIN
        ? [
            {
              source: '/letscareer-api/:path*',
              destination: `${LETSCAREER_API_ORIGIN}/api/:path*`,
            },
          ]
        : []),
      ...(POSTHOG_ENABLED
        ? [
            {
              source: '/ingest/static/:path*',
              destination: `https://${POSTHOG_REGION}-assets.i.posthog.com/static/:path*`,
            },
            {
              source: '/ingest/:path*',
              destination: `https://${POSTHOG_REGION}.i.posthog.com/:path*`,
            },
          ]
        : []),
    ];
  },
};

export default nextConfig;
