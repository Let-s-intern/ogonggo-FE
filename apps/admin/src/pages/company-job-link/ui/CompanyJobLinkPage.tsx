import { useSearchParams } from 'react-router';
import { SegmentedToggle } from '@/shared/ui/SegmentedToggle';
import { PageHeader } from '@/widgets/page-header';
import { CompanyAliasesView } from './CompanyAliasesView';
import { UnlinkedJobsView } from './UnlinkedJobsView';
import { UnmatchedNamesView } from './UnmatchedNamesView';

type View = 'jobs' | 'names' | 'aliases';

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'jobs', label: '공고별' },
  { value: 'names', label: '회사명별' },
  { value: 'aliases', label: '회사별 별칭' },
];

/** 보기마다 무엇을 하는 곳인지 한 줄. 세 보기의 차이가 이름만으로는 읽히지 않는다(사용자 요청, 2026-12-26). */
const VIEW_GUIDE: Record<View, string> = {
  jobs: '기업관 회사에 이어지지 않은 공고를 한 건씩 보고 연결합니다. 기업관에 둘 필요가 없는 공고는 연결 안 함으로 고정해 목록에서 뺍니다.',
  names:
    '미연결 공고를 회사명으로 묶어 공고가 많은 순으로 봅니다. 회사명을 별칭으로 저장하면 그 이름의 공고가 한 번에 연결되니 여기부터 정리하면 빠릅니다.',
  aliases: '기업관 회사에 저장된 공고 회사명(별칭)을 확인하고 더하거나 지웁니다.',
};

/**
 * 기업관 미연결 공고. 서버가 회사명 규칙으로 기업관 회사에 잇지 못한 채용공고를 운영자가 직접 잇는다
 * (BE `docs/prd/2026-12-25-company-job-link.md` 6.4).
 *
 * - 공고별(기본): 미연결 공고를 한 건씩 보고 골라 잇거나 연결 안 함으로 고정한다.
 * - 회사명별: 같은 회사명을 묶어 공고가 많은 순으로 보고, 회사명을 별칭으로 한 번에 잇는다.
 * - 회사별 별칭: 기업관 회사의 별칭을 보고 더하거나 지운다.
 *
 * 보기는 주소의 `?view=` 에 둔다. 보기를 바꾸면 검색어·필터·쪽은 버린다 — 보기마다 조건이 다르다.
 * 기업관 회사의 등록·수정·삭제는 여기서 하지 않는다(운영 DB 에서만 한다).
 */
export function CompanyJobLinkPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get('view');
  const view: View = VIEW_OPTIONS.some((option) => option.value === viewParam)
    ? (viewParam as View)
    : 'jobs';

  const changeView = (next: View, keyword?: string) => {
    const params = new URLSearchParams();
    if (next !== 'jobs') {
      params.set('view', next);
    }
    if (keyword) {
      params.set('keyword', keyword);
    }
    setSearchParams(params);
  };

  return (
    <>
      <PageHeader title="기업관 미연결 공고" />
      <div className="flex flex-col gap-2 pb-4">
        <div>
          <SegmentedToggle
            label="보기"
            options={VIEW_OPTIONS}
            value={view}
            onChange={(next) => changeView(next)}
          />
        </div>
        <p className="text-sm text-gray-500">{VIEW_GUIDE[view]}</p>
      </div>
      {view === 'jobs' ? <UnlinkedJobsView /> : null}
      {view === 'names' ? (
        <UnmatchedNamesView onShowJobs={(companyName) => changeView('jobs', companyName)} />
      ) : null}
      {view === 'aliases' ? <CompanyAliasesView /> : null}
    </>
  );
}
