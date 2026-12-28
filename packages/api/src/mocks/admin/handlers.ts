import type { HttpHandler } from 'msw';
import { advertisementInquiryHandlers } from './advertisementInquiries';
import { advertisementPostingHandlers } from './advertisementPostings';
import { advertisementReportHandlers } from './advertisementReports';
import { advertisementAdminHandlers } from './advertisements';
import { companyJobNameHandlers } from './companyJobNames';
import { companyPriorityHandlers } from './company-priority';
import { concernHandlers } from './concerns';
import { csvMappingHandlers } from './csvMapping';
import { contentHandlers } from './content';
import { dashboardHandlers } from './dashboard';
import { ec2InstanceHandlers } from './ec2-instances';
import { featureFlagHandlers } from './featureFlags';
import { inspectionHandlers } from './inspection';
import { memberHandlers } from './members';
import { noticeHandlers } from './notices';
import { notificationHandlers } from './notifications';
import { previewDeploymentHandlers } from './previewDeployments';
import { proxyRegistrationHandlers } from './proxy-registration';
import { recommendWeightsHandlers } from './recommend-weights';
import { work24JobFieldHandlers } from './work24-job-fields';
import { work24WorkStudyCollectionHandlers } from './work24-work-study-collection';
import { rejectionHandlers } from './rejections';
import { salesBoardHandlers } from './salesBoard';
import { salesDealHandlers } from './salesDeals';
import { salesLeadExists, salesLeadHandlers, salesOptionUsageCount } from './salesLeads';
import { salesOptionHandlers } from './salesOptions';
import { salesTableHandlers } from './salesTable';
import { timelineNoteHandlers } from './salesTimeline';
import { reviewHandlers } from './review';
import { salesNoteHandlers } from './salesNote';
import { serviceFeedbackHandlers } from './serviceFeedbacks';
import { todayJobHandlers } from './today-jobs';

/**
 * 어드민 콘솔의 MSW 핸들러.
 *
 * 사용자 API 핸들러(`../handlers.ts`)와 파일을 나눠 둔다. 두 API 는 경로 접두사도
 * (`/api/v1/admin/` 대 `/api/v1/`) 인증 방식도 다르고, `handlers.ts` 는 화면 세 벌 분량으로
 * 이미 길다(PRD `.claude/tasks/memos/prd-admin-console.md` "핸들러가 놓일 자리").
 *
 * 백엔드 `ogonggo-api-admin` 에 대응하는 API 는 아직 없다. 이 핸들러들의 요청·응답 모양이
 * 그대로 백엔드에 넘길 계약이므로, 응답 타입은 인라인 객체가 아니라 픽스처가 내보내는 이름
 * 붙은 타입을 쓴다.
 *
 * 경로에 `*` 를 앞에 붙이는 것은 사용자 핸들러와 같은 이유다 — Vite dev 서버가 `/api` 를
 * 프록시하므로 요청 URL 의 오리진이 고정되지 않는다.
 */
export const adminHandlers: HttpHandler[] = [
  ...dashboardHandlers,
  ...reviewHandlers,
  ...rejectionHandlers,
  // `contentHandlers` 의 `:jobId` 가 `today` 를 id 로 삼키므로 그보다 앞에 둔다.
  ...todayJobHandlers,
  ...inspectionHandlers,
  // 공고 회사 지정(`/jobs/:jobId/company`)이 있어 `:jobId` 한 마디 패턴을 쓰는 `contentHandlers` 보다 앞에 둔다.
  ...companyJobNameHandlers,
  ...contentHandlers,
  ...concernHandlers,
  ...memberHandlers,
  ...salesLeadHandlers,
  ...salesOptionHandlers(salesOptionUsageCount),
  ...timelineNoteHandlers(salesLeadExists),
  ...salesBoardHandlers,
  ...salesTableHandlers,
  ...salesDealHandlers,
  // 어드민 서버리스 함수(`apps/admin/api/csv-mapping.ts`)의 목이다. 백엔드 API 가 아니다.
  ...csvMappingHandlers,
  ...proxyRegistrationHandlers,
  ...noticeHandlers,
  ...serviceFeedbackHandlers,
  ...notificationHandlers,
  ...recommendWeightsHandlers,
  ...work24JobFieldHandlers,
  ...work24WorkStudyCollectionHandlers,
  ...featureFlagHandlers,
  ...companyPriorityHandlers,
  // 계약 상세를 먼저 받아 리포트 칸을 얹으므로 `advertisementAdminHandlers` 보다 앞에 둔다.
  ...advertisementReportHandlers,
  // 노출 목록에 대상 칸을 얹고 광고 공고 대상 중복을 먼저 막는다. 역시 앞에 둔다.
  ...advertisementPostingHandlers,
  ...advertisementAdminHandlers,
  ...advertisementInquiryHandlers,
  ...ec2InstanceHandlers,
  // 어드민 서버리스 함수(`apps/admin/api/sales-note.ts`)의 목이다. 백엔드 API 가 아니다.
  ...salesNoteHandlers,
  ...previewDeploymentHandlers,
];
