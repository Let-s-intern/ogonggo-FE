import Link from 'next/link';
import type { UserCompanyDetailResponse } from '@ogonggo/api';
import { Badge, Card } from '@ogonggo/ui';
import { COMPANY_SIZE_LABEL } from '@/entities/company/model/format';
import { isNewJob } from '@/entities/job/model/new-job';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
import { NewJobMark } from '@/entities/job/ui/NewJobMark';
import type { JobRecruitmentType } from '@/entities/job/model/types';
import { DdayBadge } from '@/shared/ui/DdayBadge';
import { EyeIcon } from '@/shared/ui/icons';
import { alwaysOpenLabel } from '@/shared/lib/dday';

export interface JobDetailHeaderCardProps {
  companyName: string;
  /** 이 공고의 기업관 회사. 있으면 로고와 회사명이 `/companies/{companyId}` 로 가는 링크가 된다. */
  companyId?: number;
  /**
   * 기업관 상세 응답. `companyId` 와 함께 있고 규모·업종·직원 수·설립 연도 가운데 값이 하나라도 있으면 회사명 아래에
   * 기업 정보 줄을, 회사명 오른쪽에 `기업 정보 보기` 링크를 그린다.
   */
  company?: Pick<
    UserCompanyDetailResponse,
    'size' | 'industry' | 'employeeCount' | 'establishedDate'
  >;
  logoUrl?: string;
  region?: string;
  title: string;
  recruitmentType: JobRecruitmentType;
  recruitmentEndAt?: string;
  viewCount: number;
  /** 등록 시각. 24시간 안이면 제목 앞에 주황 `N` 을 단다(`isNewJob`). */
  registeredAt?: string;
  /**
   * `page` 는 `/jobs/[jobId]` 화면(v12 시안), `modal` 은 공고 달력의 상세 모달이다. 모달은 v6 시안
   * (`docs/asset/v6 공고달력/공고 상세 모달.png`)의 회색 카드 모양을 그대로 유지한다.
   */
  layout?: 'page' | 'modal';
}

/**
 * `page` 는 v12 시안 실측값이다. `modal` 은 v12 이전 원본 클래스(`0cb382b`)를 한 글자도 바꾸지 않고 옮겼다.
 */
const STYLES = {
  page: {
    root: 'p-4 md:px-0 md:py-6',
    logo: 'h-10 w-10 md:h-13 md:w-13',
    name: 'text-sm font-semibold text-gray-600 md:text-base',
    region: 'mt-1 text-xs text-gray-400 md:text-sm',
    title: 'mt-7 text-lg font-bold text-gray-800 md:text-3xl',
    row: 'mt-5 flex items-center gap-3 text-sm md:mt-6 md:gap-5 md:text-base',
    views: 'ml-auto flex items-center gap-1 text-xs text-gray-400',
    eye: 'h-3.5 w-3.5',
  },
  modal: {
    root: 'bg-gray-50 p-4 md:p-8',
    logo: 'h-10 w-10 md:h-16 md:w-16',
    name: 'font-bold text-gray-900',
    region: 'text-sm text-gray-500',
    title: 'mt-4 text-xl font-bold text-gray-900 md:mt-6 md:text-3xl',
    row: 'flex items-center gap-3 text-sm',
    views: 'ml-auto flex items-center gap-1 text-gray-400',
    eye: 'h-4 w-4',
  },
} as const;

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 상세 헤더 마감일시 문구("7/25(토) 23:59 마감"). `entities/job/ui/JobMeta.tsx`의
 * `formatDeadline`은 목록 카드용 짧은 표기("~7.25 마감")라 요일·시각이 없다 — 이 화면
 * 전용으로 로컬에 둔다.
 */
export function formatDeadlineText(
  recruitmentType: JobRecruitmentType,
  recruitmentEndAt?: string,
): string {
  if (recruitmentType === 'ALWAYS_OPEN' || !recruitmentEndAt) {
    return alwaysOpenLabel('job');
  }
  const end = new Date(recruitmentEndAt);
  const weekday = WEEKDAY_LABELS[end.getDay()];
  const hours = String(end.getHours()).padStart(2, '0');
  const minutes = String(end.getMinutes()).padStart(2, '0');
  return `${end.getMonth() + 1}/${end.getDate()}(${weekday}) ${hours}:${minutes} 마감`;
}

/**
 * 상세 페이지 상단 회사 정보 헤더 — 로고, 회사명·지역(업종은 대응 필드 없어 뺀다, PRD 10절), 제목,
 * D-day 배지·마감일시, 조회수. "댓글" 아이콘·수는 뺀다(PRD 10절).
 *
 * v12 시안(`docs/asset/v12 채용공고 상세/상세 기본.webp`, `모바일 상세 하단 고정바.png`)은 헤더에
 * 카드 배경·테두리·구분선이 없다. 데스크톱은 글자가 아래 본문 열의 가장자리에서 바로 시작하고
 * (`md:px-0`), 모바일은 카드가 있던 자리만큼 안쪽으로 16px 들어간다(`p-4`). 크기는 시안 실측이다 —
 * 모바일은 제목 18px · 회사명 14px · 로고 40px, 데스크톱은 제목 24px · 회사명 16px · 로고 52px.
 *
 * `layout="modal"` 이면 카드 배경·구분선이 있는 v12 이전 모양이다. 부르는 쪽(`JobDetailView`)이 같은
 * `layout` 을 넘겨야 모달이 옛 모양을 지킨다.
 *
 * 기업관에 있는 회사(`companyId`)면 로고와 회사명이 기업관 상세로 가는 링크다. 없으면 링크 없이 그대로 그린다.
 *
 * 기업관 응답(`company`)에 값이 있으면 회사명 아래에 기업 정보 한 줄을 둔다: 규모 배지, 업종, 직원 수, 설립 연도 가운데
 * 있는 것. 표기는 기업관 상세(`widgets/company-detail/ui/CompanyDetailView.tsx`)와 같다 — 규모는 추정값이라 `추정` 을
 * 붙인다. 업종만 말줄임하고, 한 줄에 다 못 들어가면 줄을 바꾼다. 네 값이 모두 없으면 그 줄과 `기업 정보 보기` 를 그리지
 * 않는다.
 */
export function JobDetailHeaderCard({
  companyName,
  companyId,
  company,
  logoUrl,
  region,
  title,
  recruitmentType,
  recruitmentEndAt,
  viewCount,
  registeredAt,
  layout = 'page',
}: JobDetailHeaderCardProps) {
  const styles = STYLES[layout];
  const logo = <CompanyLogo companyName={companyName} logoUrl={logoUrl} className={styles.logo} />;
  const sizeLabel = company?.size ? COMPANY_SIZE_LABEL[company.size] : undefined;
  const companyFacts = [
    company?.employeeCount === undefined
      ? undefined
      : `직원 ${company.employeeCount.toLocaleString('ko-KR')}명`,
    company?.establishedDate ? `${company.establishedDate.slice(0, 4)}년 설립` : undefined,
  ].filter((fact): fact is string => Boolean(fact));
  const industry = company?.industry;
  const showCompanyInfo =
    companyId !== undefined && Boolean(sizeLabel || industry || companyFacts.length > 0);
  const content = (
    <>
      <div className="flex items-center gap-3">
        {companyId === undefined ? (
          logo
        ) : (
          <Link
            href={`/companies/${companyId}`}
            aria-label={`${companyName} 기업 정보`}
            className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            {logo}
          </Link>
        )}
        <div className={showCompanyInfo ? 'min-w-0 flex-1' : undefined}>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className={styles.name}>
              {companyId === undefined ? (
                companyName
              ) : (
                <Link
                  href={`/companies/${companyId}`}
                  className="hover:underline rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                >
                  {companyName}
                </Link>
              )}
            </p>
            {showCompanyInfo ? (
              <Link
                href={`/companies/${companyId}`}
                className="flex shrink-0 items-center gap-1 text-xs text-gray-500 hover:text-blue-500 md:text-sm"
              >
                기업 정보 보기
                <span aria-hidden="true" className="icon-[lucide--chevron-right] block h-4 w-4" />
              </Link>
            ) : null}
          </div>
          {showCompanyInfo ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-gray-500">
              {sizeLabel ? (
                <Badge tone="main" className="shrink-0 px-1.5 py-0.5 text-xs">
                  {sizeLabel} 추정
                </Badge>
              ) : null}
              {industry ? <span className="max-w-full min-w-0 truncate">{industry}</span> : null}
              {companyFacts.map((fact, index) => (
                <span key={fact} className="shrink-0 whitespace-nowrap">
                  {industry || index > 0 ? '· ' : ''}
                  {fact}
                </span>
              ))}
            </div>
          ) : null}
          {region ? <p className={styles.region}>{region}</p> : null}
        </div>
      </div>
      <h1 className={styles.title}>
        {isNewJob(registeredAt) ? (
          <NewJobMark className="relative -top-0.5 mr-2 size-5 align-middle text-[11px] md:size-6 md:text-xs" />
        ) : null}
        {title}
      </h1>
      {layout === 'modal' ? <hr className="my-4 border-gray-200 md:my-6" /> : null}
      <div className={styles.row}>
        <DdayBadge recruitmentType={recruitmentType} recruitmentEndAt={recruitmentEndAt} />
        <span className="text-gray-500">
          {formatDeadlineText(recruitmentType, recruitmentEndAt)}
        </span>
        <span className={styles.views}>
          <EyeIcon className={styles.eye} />
          {viewCount}
        </span>
      </div>
    </>
  );

  return layout === 'modal' ? (
    <Card className={styles.root}>{content}</Card>
  ) : (
    <div className={styles.root}>{content}</div>
  );
}
