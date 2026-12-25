import { notFound } from 'next/navigation';
import { contentFieldLabel, getPublicBootcamp } from '@ogonggo/api';
import type { SuccessResponseUserBootcampDetailResponse } from '@ogonggo/api';
import { fetchCompanyNameIndex } from '@/entities/company/api/companyHall';
import { COMPANY_HALL_FLAG } from '@/entities/company/model/companyHallFlag';
import { companyIdOfName } from '@/entities/company/model/companyNameIndex';
import { isFeatureEnabled } from '@/shared/api/featureFlag.server';
import { toBootcampInfo } from '@/entities/bootcamp/model/analytics';
import type { BootcampDetail } from '@/entities/bootcamp/model/types';
import { DetailContentTracker } from '@/shared/analytics/DetailContentTracker';
import { closedLabel } from '@/shared/lib/dday';
import { ApplyCta } from '@/shared/ui/ApplyCta';
import { DdayBadge } from '@/shared/ui/DdayBadge';
import { StickyApplyBar } from '@/shared/ui/StickyApplyBar';
import { BookmarkHintBand } from '@/features/bookmark';
import { DetailSidebarSection } from '@/shared/ui/DetailSidebarSection';
import { SideBannerSlot } from '@/widgets/home-banner';
import { BootcampRecommendedChallenges } from '@/widgets/lets-career-recommend';
import { BootcampCurriculum } from './BootcampCurriculum';
import { BootcampDetailBreadcrumb } from './BootcampDetailBreadcrumb';
import { BootcampDetailHeaderCard, formatDeadlineText } from './BootcampDetailHeaderCard';
import { BootcampInfoGrid } from './BootcampInfoGrid';
import { BootcampPhotos } from './BootcampPhotos';
import { SideAdBootcamps } from './SideAdBootcamps';
import { SimilarBootcamps } from './SimilarBootcamps';

export interface BootcampDetailViewProps {
  bootcampId: number;
}

/**
 * 공개 상세는 `getPublicBootcamp`(`GET /api/v1/bootcamps/{bootcampId}`)이다 —
 * `getMyBootcamp`는 기업 회원용 `/api/v1/users/me/bootcamps/{id}`라 이 화면이 쓰지 않는다
 * (PRD 3절).
 *
 * 응답 언랩과 404 처리는 `widgets/job-detail/ui/JobDetailView.tsx`의 `fetchJobDetail`과 같다 —
 * 생성 타입은 `{ data, status, headers }`를 선언하지만 `httpClient`는 파싱된 body를 그대로
 * 주고, 404는 `Error("GET /api/v1/bootcamps/{id} failed: 404")`로 던져지므로 메시지 끝의 상태
 * 코드로 가려내 `notFound()`로 바꾼다. 그 외 오류는 다시 던진다.
 */
export async function fetchBootcampDetail(bootcampId: number): Promise<BootcampDetail> {
  let response: SuccessResponseUserBootcampDetailResponse;
  try {
    response = (await getPublicBootcamp(
      bootcampId,
    )) as unknown as SuccessResponseUserBootcampDetailResponse;
  } catch (error) {
    if (error instanceof Error && error.message.endsWith(': 404')) {
      notFound();
    }
    throw error;
  }

  if (!response.data) {
    notFound();
  }

  return response.data;
}

/**
 * `신청하러 가기` 링크 — `applicationMethod`가 `EXTERNAL_PAGE`면 `applicationUrl`,
 * `EMAIL`이면 `mailto:managerEmail`이다(PRD 4.2 표). 해당 값이 비어 있으면 `undefined`를
 * 돌려주고, 그때는 버튼 없이 북마크 칸만 남는다(`shared/ui/ApplyCta.tsx`).
 */
function buildApplicationHref(bootcamp: BootcampDetail): string | undefined {
  if (bootcamp.applicationMethod === 'EMAIL') {
    return bootcamp.managerEmail ? `mailto:${bootcamp.managerEmail}` : undefined;
  }
  return bootcamp.applicationUrl;
}

/** 제목과 평문 한 덩어리. 부트캠프 본문 칸은 줄바꿈을 그대로 보관한다. 비었으면 그리지 않는다. */
function BootcampTextSection({ title, body }: { title: string; body: string | undefined }) {
  if (!body?.trim()) {
    return null;
  }
  return (
    <section>
      <h2 className="text-lg font-bold text-gray-900">{title}</h2>
      <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{body}</p>
    </section>
  );
}

/**
 * 교육·부트캠프 상세 — `docs/asset/교육부트캠프 상세페이지.png` 순서(브레드크럼 → 헤더 카드 →
 * 정보 그리드·본문 / 사이드바)로 조합한다. 2단 비율·여백(`lg:grid-cols-[739fr_323fr]`, `px-8`,
 * `lg:gap-15`)은 채용공고 상세와 같은 값이다 — 두 상세 화면의 글자 시작 x가 한 줄로 맞아야
 * 한다(PRD 7절).
 *
 * 컬럼 폭에 `minmax(0, ...)`를 쓴다. 그냥 `739fr_323fr`로 두면 그리드 아이템의
 * `min-width: auto` 때문에 사이드바의 긴 제목이 줄지 못하고 컬럼을 밀어내 비율이 깨진다 —
 * 본문이 좁아지고 사이드바가 넓어지는 증상이었다.
 */
export async function BootcampDetailView({ bootcampId }: BootcampDetailViewProps) {
  const [bootcamp, companyHallEnabled] = await Promise.all([
    fetchBootcampDetail(bootcampId),
    isFeatureEnabled(COMPANY_HALL_FLAG),
  ]);
  // 운영사의 기업관 회사. 부트캠프는 제목을 보지 않고 운영사 이름으로만 찾는다. 기업관 플래그가 꺼져 있으면 링크를 그리지 않는다.
  const companyId = companyHallEnabled
    ? companyIdOfName(await fetchCompanyNameIndex(), bootcamp.companyName)
    : undefined;

  return (
    <div className="flex w-full max-w-page flex-col gap-4">
      <DetailContentTracker targetType="BOOTCAMP" targetId={bootcamp.id} />
      <BootcampDetailBreadcrumb />
      <BootcampDetailHeaderCard bootcamp={bootcamp} companyId={companyId} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,739fr)_minmax(0,323fr)] lg:gap-15">
        <div className="flex flex-col gap-10">
          <BootcampInfoGrid bootcamp={bootcamp} />
          {/* 본문 글자는 위 정보 박스 안 글자와 같은 자리에서 시작한다 — 박스의 `p-4` 와 테두리 1px 를
              더한 17px 만큼 들인다. */}
          <div className="flex flex-col gap-10 px-[17px]">
            {/* 비즈니스 폼이 "입력한 순서대로 노출" 한다고 안내하는 순서다(상세 내용 → 커리큘럼 → 강사 정보 →
              교육 특징/혜택 → 수료 조건). 지원 자격은 그 폼에 칸이 없어 뒤에 둔다. 값이 없는 칸은 제목째 사라진다 —
              커리큘럼과 같은 규칙이다. */}
            <BootcampTextSection
              title={contentFieldLabel('BootcampContentField', 'content')}
              body={bootcamp.content}
            />
            <BootcampCurriculum curriculums={bootcamp.curriculums} />
            <BootcampTextSection title="강사 정보" body={bootcamp.instructorInfo} />
            <BootcampTextSection title="교육 특징/혜택" body={bootcamp.programFeatures} />
            <BootcampTextSection title="수료 조건" body={bootcamp.completionRequirements} />
            <BootcampTextSection
              title={contentFieldLabel('BootcampContentField', 'eligibilityAndSelectionProcess')}
              body={bootcamp.eligibilityAndSelectionProcess}
            />
            <BootcampPhotos images={bootcamp.images} />
          </div>
        </div>
        <aside className="flex flex-col gap-6">
          <StickyApplyBar
            hint={
              <BookmarkHintBand
                kind="bootcamps"
                id={bootcamp.id}
                bookmarked={bootcamp.bookmarked}
              />
            }
            summary={
              <>
                <span>
                  {formatDeadlineText(bootcamp.recruitmentType, bootcamp.recruitmentEndAt)}
                </span>
                <DdayBadge
                  recruitmentType={bootcamp.recruitmentType}
                  recruitmentEndAt={bootcamp.recruitmentEndAt}
                />
              </>
            }
          >
            <ApplyCta
              href={buildApplicationHref(bootcamp)}
              label="신청하러 가기"
              kind="bootcamps"
              id={bootcamp.id}
              bookmarked={bootcamp.bookmarked}
              bookmarkCount={bootcamp.bookmarkCount}
              applyEvent={{ event: 'program_apply_click', params: toBootcampInfo(bootcamp) }}
              share={{
                kind: 'bootcamps',
                title: bootcamp.title,
                organizationName: bootcamp.companyName,
                path: `/bootcamps/${bootcamp.id}`,
                recruitmentEndAt:
                  bootcamp.recruitmentType === 'ALWAYS_OPEN'
                    ? undefined
                    : bootcamp.recruitmentEndAt,
              }}
              // 잘못 등록된 신청 링크를 보여 주지 않으려고 직접 확인한다(이슈 #482). 이메일 신청은 뺀다.
              sourceCheck={
                bootcamp.applicationMethod === 'EXTERNAL_PAGE' && bootcamp.applicationUrl
                  ? {
                      path: `/source-check/bootcamps/${bootcamp.id}`,
                      closedLabel: closedLabel('bootcamp'),
                    }
                  : undefined
              }
            />
          </StickyApplyBar>
          {/* 광고 공고 자리(`BOOTCAMP_DETAIL_SIDE`, 계약 11절). 신청 버튼 바로 아래 사이드바 맨 위이고, 좁은 화면에서는
              사이드바째 본문 아래로 내려간다. 보일 광고가 없으면 띠까지 숨는다. */}
          <DetailSidebarSection>
            <SideAdBootcamps excludeBootcampId={bootcamp.id} />
          </DetailSidebarSection>
          <DetailSidebarSection>
            <BootcampRecommendedChallenges />
          </DetailSidebarSection>
          <DetailSidebarSection>
            <SimilarBootcamps excludeBootcampId={bootcamp.id} />
          </DetailSidebarSection>
          {/* 배너 자리(`BOOTCAMP_DETAIL_SIDE`, 이슈 #573). 공고 상세와 같이 비슷한 목록 바로 아래이고, 좁은 화면에서는
              사이드바째 본문 아래로 내려간다. 노출 중인 배너가 없으면 띠까지 숨는다. */}
          <DetailSidebarSection>
            <SideBannerSlot placement="BOOTCAMP_DETAIL_SIDE" />
          </DetailSidebarSection>
        </aside>
      </div>
    </div>
  );
}
