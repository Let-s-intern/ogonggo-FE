import { Navigate, createBrowserRouter, useLocation } from 'react-router';
import { AdminLayout } from '@/widgets/admin-layout';
import { AdContractDetailPage } from '@/pages/ad-contract-detail';
import { AdContractListPage } from '@/pages/ad-contract-list';
import { AdInquiryListPage } from '@/pages/ad-inquiry-list';
import { AdPostingSettingsPage } from '@/pages/ad-posting-settings';
import { AdProductListPage } from '@/pages/ad-product-list';
import { BannerSettingsPage } from '@/pages/banner-settings';
import { BootcampDetailPage } from '@/pages/bootcamp-detail';
import { BootcampEditPage } from '@/pages/bootcamp-edit';
import { BootcampListPage } from '@/pages/bootcamp-list';
import { CompanyMemberDetailPage } from '@/pages/company-member-detail';
import { CompanyPriorityPage } from '@/pages/company-priority';
import { ConcernDetailPage } from '@/pages/concern-detail';
import { ConcernListPage } from '@/pages/concern-list';
import { CompanyMemberListPage } from '@/pages/company-member-list';
import { FeatureFlagsPage } from '@/pages/feature-flags';
import { CompanyJobLinkPage } from '@/pages/company-job-link';
import { JobDetailPage } from '@/pages/job-detail';
import { JobListPage } from '@/pages/job-list';
import { LoginPage } from '@/pages/login';
import { NewJobReviewPage } from '@/pages/new-job-review';
import { NoticeListPage } from '@/pages/notice-list';
import { NotificationBatchDetailPage } from '@/pages/notification-batch-detail';
import { NotificationHistoryPage } from '@/pages/notification-history';
import { NotificationSendPage } from '@/pages/notification-send';
import { NotFoundPage } from '@/pages/not-found';
import { PreviewDeploymentsPage } from '@/pages/preview-deployments';
import { ProxyBootcampNewPage } from '@/pages/proxy-bootcamp-new';
import { ProxyJobNewPage } from '@/pages/proxy-job-new';
import { RecommendWeightsPage } from '@/pages/recommend-weights';
import { RejectionsPage } from '@/pages/rejections';
import { SalesAccountsPage } from '@/pages/sales-accounts';
import { SalesBoardPage } from '@/pages/sales-board';
import { SalesLeadListPage } from '@/pages/sales-lead-list';
import { SalesRevenuePanel } from '@/pages/sales-revenue';
import { ReviewQueuePage } from '@/pages/review-queue';
import { ServerInstancesPage } from '@/pages/server-instances';
import { ServiceFeedbackListPage } from '@/pages/service-feedback-list';
import { SideStudyDetailPage } from '@/pages/side-study-detail';
import { SideStudyListPage } from '@/pages/side-study-list';
import { StatsPage } from '@/pages/stats';
import { TodayJobsPage } from '@/pages/today-jobs';
import { UserMemberDetailPage } from '@/pages/user-member-detail';
import { UserMemberListPage } from '@/pages/user-member-list';
import { Work24JobFieldsPage } from '@/pages/work24-job-fields';
import { RequireAuth } from './RequireAuth';

/**
 * 옛 목록 주소(`/members/companies`, `/members/leads`, `/members/customers`)를 회원·리드·고객사 페이지의 그 탭으로
 * 보낸다. 쿼리를 그대로 넘겨 `/members/leads?lead=3` 이 리드 탭의 그 상세로 열린다. 탭은 옛 주소가 정한다.
 * 옛 고객사 상세(`/members/customers?customer=1`)는 탭 페이지가 `lead=1` 로 바꾼다(`SalesAccountsPage`).
 * 기록을 바꿔 써서 뒤로가기가 옛 주소로 돌아와 다시 넘어가는 일이 없다.
 */
function SalesAccountsRedirect({ tab }: { tab: 'companies' | 'leads' | 'customers' }) {
  const params = new URLSearchParams(useLocation().search);
  params.delete('tab');
  const rest = params.toString();
  return <Navigate to={`/sales/accounts?tab=${tab}${rest ? `&${rest}` : ''}`} replace />;
}

/**
 * 옛 매출 주소(`/sales/revenue`)를 세일즈 보드의 `매출` 탭으로 보낸다(2026-12-09 사용자). 쿼리(`?lead=` 등)는 그대로 넘긴다.
 */
function SalesRevenueRedirect() {
  const params = new URLSearchParams(useLocation().search);
  params.set('view', 'revenue');
  return <Navigate to={`/sales/board?${params.toString()}`} replace />;
}

/**
 * 메뉴 트리가 그대로 경로가 된다(PRD `.claude/tasks/memos/prd-admin-console.md` "라우팅").
 *
 * 좌측 메뉴는 `@/shared/config/navigation` 한 곳에서 나오고, 여기 목록 경로가 그것과 1:1 로
 * 맞아야 한다. 어긋나면 메뉴를 눌렀을 때 404 가 난다.
 */
export const router = createBrowserRouter([
  // 좌측 메뉴 틀 밖에 둔다. 로그인 전에는 메뉴가 부를 API 가 모두 401 이다.
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AdminLayout />
      </RequireAuth>
    ),
    children: [
      // 대시보드는 집계 API 가 없어 숨겼다. 로그인 뒤와 404 의 `/` 는 첫 메뉴로 보낸다.
      { index: true, element: <Navigate to="/content/jobs" replace /> },

      { path: 'content/jobs', element: <JobListPage /> },
      { path: 'content/jobs/:jobId', element: <JobDetailPage /> },
      { path: 'content/new-jobs', element: <NewJobReviewPage /> },
      { path: 'content/company-job-link', element: <CompanyJobLinkPage /> },
      { path: 'content/bootcamps', element: <BootcampListPage /> },
      { path: 'content/bootcamps/:bootcampId', element: <BootcampDetailPage /> },
      { path: 'content/bootcamps/:bootcampId/edit', element: <BootcampEditPage /> },
      { path: 'content/side-studies', element: <SideStudyListPage /> },
      { path: 'content/side-studies/:postId', element: <SideStudyDetailPage /> },
      { path: 'content/concerns', element: <ConcernListPage /> },
      { path: 'content/concerns/:concernId', element: <ConcernDetailPage /> },

      { path: 'ads/review', element: <ReviewQueuePage /> },
      { path: 'ads/rejections', element: <RejectionsPage /> },

      // 비즈니스 등록 채용공고·부트캠프만 보는 목록. 유저 구역의 같은 화면을 등록 경로만 묶어 쓴다.
      {
        path: 'business/jobs',
        element: <JobListPage key="business" fixedSource="COMPANY" title="비즈니스 채용공고" />,
      },
      {
        path: 'business/bootcamps',
        element: (
          <BootcampListPage
            key="business"
            fixedSource="COMPANY"
            title="비즈니스 부트캠프"
            detailBasePath="/business/bootcamps"
          />
        ),
      },
      { path: 'business/bootcamps/:bootcampId', element: <BootcampDetailPage /> },
      { path: 'business/bootcamps/:bootcampId/edit', element: <BootcampEditPage /> },
      {
        path: 'business/ad-inquiries',
        element: <AdInquiryListPage title="무료 홍보 신청" fixedInquiryType="FREE_PROMOTION" />,
      },
      {
        path: 'business/rejected-ad-inquiries',
        // 경로가 달라도 같은 컴포넌트라 key 가 없으면 메뉴를 옮겨도 상태가 남는다.
        element: (
          <AdInquiryListPage
            key="rejected"
            view="rejected"
            title="반려한 무료 홍보"
            fixedInquiryType="FREE_PROMOTION"
          />
        ),
      },
      {
        path: 'business/advertisement-applications',
        element: <AdContractListPage key="applications" view="applications" />,
      },
      {
        path: 'business/advertisement-contracts',
        element: <AdContractListPage key="contracts" view="contracts" />,
      },
      {
        path: 'business/advertisement-contracts/:contractId',
        element: <AdContractDetailPage />,
      },
      { path: 'business/advertisement-products', element: <AdProductListPage /> },
      { path: 'business/banners', element: <BannerSettingsPage /> },
      { path: 'business/ad-postings', element: <AdPostingSettingsPage /> },

      { path: 'placements/pick-jobs', element: <TodayJobsPage /> },
      { path: 'placements/recommend-weights', element: <RecommendWeightsPage /> },
      { path: 'placements/company-priority', element: <CompanyPriorityPage /> },

      { path: 'members/users', element: <UserMemberListPage /> },
      { path: 'members/users/:memberId', element: <UserMemberDetailPage /> },
      // 옛 목록 주소. 세 목록은 `sales/accounts` 의 탭으로 옮겼다. 북마크와 주고받은 링크를 위해 남긴다.
      { path: 'members/companies', element: <SalesAccountsRedirect tab="companies" /> },
      { path: 'members/leads', element: <SalesAccountsRedirect tab="leads" /> },
      { path: 'members/customers', element: <SalesAccountsRedirect tab="customers" /> },
      // 세일즈 보드(칸반). 리드를 단계별 칸에 놓는다. 상세는 리드 목록과 같은 모달(`?lead=<id>`)이다.
      // 매출(딜 기준 대시보드·표)은 보드의 `매출` 탭이다. 페이지끼리 가져오지 않도록 여기서 넣는다.
      { path: 'sales/board', element: <SalesBoardPage revenuePanel={<SalesRevenuePanel />} /> },
      // 옛 매출 주소. 보드의 `매출` 탭으로 보낸다.
      { path: 'sales/revenue', element: <SalesRevenueRedirect /> },
      // 비즈니스 회원, 리드, 고객사를 한 페이지의 탭(`?tab=`)으로 본다. 페이지가 다른 페이지를 가져오지 않도록 세 화면은
      // 여기서 넣는다.
      {
        path: 'sales/accounts',
        element: (
          <SalesAccountsPage
            panels={{
              companies: <CompanyMemberListPage embedded />,
              leads: <SalesLeadListPage embedded kind="LEAD" />,
              customers: <SalesLeadListPage embedded kind="CUSTOMER" />,
            }}
          />
        ),
      },
      { path: 'members/companies/:memberId', element: <CompanyMemberDetailPage /> },
      // 비즈니스 회원 대신 공고를 올린다(FE #568). 메뉴에는 없고 회원 상세의 버튼으로 들어온다.
      { path: 'members/companies/:memberId/jobs/new', element: <ProxyJobNewPage /> },
      { path: 'members/companies/:memberId/bootcamps/new', element: <ProxyBootcampNewPage /> },

      { path: 'support/notices', element: <NoticeListPage /> },
      { path: 'support/feedbacks', element: <ServiceFeedbackListPage /> },

      { path: 'notifications/send', element: <NotificationSendPage /> },
      { path: 'notifications/history/:channel', element: <NotificationHistoryPage /> },
      { path: 'notifications/batches/:batchId', element: <NotificationBatchDetailPage /> },

      { path: 'stats', element: <StatsPage /> },

      { path: 'developer/feature-flags', element: <FeatureFlagsPage /> },

      { path: 'tools/servers', element: <ServerInstancesPage /> },
      { path: 'tools/work24-job-fields', element: <Work24JobFieldsPage /> },
      { path: 'tools/previews', element: <PreviewDeploymentsPage /> },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
