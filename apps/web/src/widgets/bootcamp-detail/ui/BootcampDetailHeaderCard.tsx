import Link from 'next/link';
import { Card } from '@ogonggo/ui';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
import type { BootcampDetail } from '@/entities/bootcamp/model/types';
import { DdayBadge } from '@/shared/ui/DdayBadge';
import { EyeIcon } from '@/shared/ui/icons';
import { alwaysOpenLabel } from '@/shared/lib/dday';

export interface BootcampDetailHeaderCardProps {
  bootcamp: BootcampDetail;
  /** 운영사의 기업관 회사. 있으면 로고와 운영사명이 `/companies/{companyId}` 로 가는 링크가 된다. */
  companyId?: number;
}

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 헤더의 마감일시 문구("7/25(토) 23:59 마감"). 채용공고 상세의 같은 문구를 만드는
 * `widgets/job-detail/ui/JobDetailHeaderCard.tsx`의 `formatDeadlineText`와 같은 형식이다 —
 * 위젯끼리 임포트하지 않으므로(`widgets/README.md`) 여기에 따로 둔다. 상시 모집은
 * `recruitmentType`이 `ALWAYS_OPEN`인 건(픽스처 9번)이다.
 */
export function formatDeadlineText(
  recruitmentType: BootcampDetail['recruitmentType'],
  recruitmentEndAt?: string,
): string {
  if (recruitmentType === 'ALWAYS_OPEN' || !recruitmentEndAt) {
    return alwaysOpenLabel('bootcamp');
  }
  const end = new Date(recruitmentEndAt);
  const weekday = WEEKDAY_LABELS[end.getDay()];
  const hours = String(end.getHours()).padStart(2, '0');
  const minutes = String(end.getMinutes()).padStart(2, '0');
  return `${end.getMonth() + 1}/${end.getDate()}(${weekday}) ${hours}:${minutes} 마감`;
}

/**
 * `교육부트캠프 상세페이지.png` 상단 카드 — 대표 이미지 + 회사명 + `교육 · <프로그램 유형>` +
 * 제목 + 구분선 + D-day 배지 · 마감 일시 · 조회수. 여백(`p-8`)과 구성은 채용공고 상세 헤더
 * 카드와 같은 값이다.
 *
 * 목업의 로고 자리는 회색 사각형이다. 운영 회사 로고(`logoUrl`)를 채용공고 상세 헤더와 같은
 * `CompanyLogo`로 그린다. 로고가 없으면(새싹 과정) 대표 이미지(`representativeImageUrl`)를 로고
 * 자리에 맞춰 넣는다 — 잘리거나 늘어나지 않는다.
 *
 * API 없음: 목업 헤더 우측의 "댓글" 아이콘·수는 그리지 않는다 — 응답의 `commentCount`는 새싹의
 * 수강후기 수라 목업의 댓글과 다른 값이고, 채용공고 상세에서도 같은 이유로 뺐다(PRD 8절).
 *
 * 운영사가 기업관에 있는 회사(`companyId`)면 로고와 운영사명이 기업관 상세로 가는 링크다. 없으면 링크 없이 그대로 그린다.
 */
export function BootcampDetailHeaderCard({ bootcamp, companyId }: BootcampDetailHeaderCardProps) {
  const logo = (
    <CompanyLogo
      companyName={bootcamp.companyName}
      logoUrl={bootcamp.logoUrl ?? bootcamp.representativeImageUrl}
      className="h-10 w-10 shrink-0 md:h-16 md:w-16"
    />
  );
  return (
    <Card className="bg-gray-50 p-4 md:p-8">
      <div className="flex items-center gap-3">
        {companyId === undefined ? (
          logo
        ) : (
          <Link
            href={`/companies/${companyId}`}
            aria-label={`${bootcamp.companyName} 기업 정보`}
            className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            {logo}
          </Link>
        )}
        <div>
          <p className="font-bold text-gray-900">
            {companyId === undefined ? (
              bootcamp.companyName
            ) : (
              <Link
                href={`/companies/${companyId}`}
                className="hover:underline rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              >
                {bootcamp.companyName}
              </Link>
            )}
          </p>
          <p className="text-sm text-gray-500">교육 · {bootcamp.programType}</p>
        </div>
      </div>
      <h1 className="mt-4 text-xl font-bold text-gray-900 md:mt-6 md:text-3xl">{bootcamp.title}</h1>
      <hr className="my-4 border-gray-200 md:my-6" />
      <div className="flex items-center gap-3 text-sm">
        <DdayBadge
          recruitmentType={bootcamp.recruitmentType}
          recruitmentEndAt={bootcamp.recruitmentEndAt}
        />
        <span className="text-gray-500">
          {formatDeadlineText(bootcamp.recruitmentType, bootcamp.recruitmentEndAt)}
        </span>
        <span className="ml-auto flex items-center gap-1 text-gray-400">
          <EyeIcon className="h-4 w-4" />
          {bootcamp.viewCount}
        </span>
      </div>
    </Card>
  );
}
