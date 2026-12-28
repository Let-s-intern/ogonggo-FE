import Link from 'next/link';
import { MenuItem, SearchInput } from '@ogonggo/ui';
import { SortToggle } from '@/shared/ui/SortToggle';
import {
  ACTIVITY_SORTS,
  ACTIVITY_TABS,
  buildActivityListHref,
  type ActivityListQuery,
} from '../lib/query';

/**
 * 카드 위의 분야 탭과 검색·정렬. 모양은 부트캠프 목록(`BootcampListControls`)과 같다. 분야가 여덟이라 좁은
 * 화면에서는 탭을 옆으로 민다. 검색은 백엔드 자동완성을 쓰는 `SearchCommand` 대신 GET 폼이다.
 */
export function ActivityListControls({ query }: { query: ActivityListQuery }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-4">
      <nav
        className="flex max-w-full items-center gap-5 overflow-x-auto whitespace-nowrap"
        aria-label="활동 분야"
      >
        {ACTIVITY_TABS.map(({ key, label }) => (
          <Link
            key={key}
            href={buildActivityListHref(query, { tab: key })}
            aria-current={key === query.tab ? 'page' : undefined}
            className="shrink-0"
          >
            <MenuItem state={key === query.tab ? 'current' : 'default'} className="text-lg">
              {label}
            </MenuItem>
          </Link>
        ))}
      </nav>
      <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto">
        <form action="/activities" role="search" className="flex-1 md:w-60 md:flex-none">
          {query.tab !== 'all' ? <input type="hidden" name="tab" value={query.tab} /> : null}
          {query.sort !== 'LATEST' ? <input type="hidden" name="sort" value={query.sort} /> : null}
          <SearchInput
            key={query.q}
            name="q"
            defaultValue={query.q}
            maxLength={100}
            placeholder="대외활동 검색"
            aria-label="대외활동 검색"
          />
        </form>
        <SortToggle
          options={[...ACTIVITY_SORTS]}
          current={query.sort}
          buildHref={(sort) => buildActivityListHref(query, { sort })}
        />
      </div>
    </div>
  );
}
