import Link from 'next/link';
import { cn, FilterButton, MenuItem, SearchInput } from '@ogonggo/ui';
import type { ActivityFilterGroup } from '@/entities/activity/api/activityRepository';
import { displayName } from '@/entities/activity/model/format';
import { ACTIVITY_SORTS, ACTIVITY_STATUSES } from '@/entities/activity/model/select';
import { SortToggle } from '@/shared/ui/SortToggle';
import {
  ACTIVITY_TABS,
  activityListParams,
  buildActivityListHref,
  type ActivityListQuery,
} from '../lib/query';

/** 필터 하나. `SortToggle` 처럼 자바스크립트 없이 여닫고, 고르면 `응모 대상: 대학생` 으로 바뀐다. */
function FilterDropdown({
  group: { key, label, options },
  query,
}: {
  group: ActivityFilterGroup;
  query: ActivityListQuery;
}) {
  const current = query.filters[key];
  const currentLabel =
    current && (options.find(({ value }) => value === current)?.label ?? displayName(current));
  const hrefOf = (value: string | undefined) => {
    const { [key]: _removed, ...rest } = query.filters;
    return buildActivityListHref(query, { filters: value ? { ...rest, [key]: value } : rest });
  };

  return (
    <details data-dropdown className="group relative">
      <FilterButton
        state={current ? 'selected' : 'default'}
        className={cn(
          'whitespace-nowrap group-open:[&>span]:rotate-180',
          current ? 'border-blue-500' : 'bg-white text-gray-600',
        )}
      >
        {currentLabel ? `${label}: ${currentLabel}` : label}
      </FilterButton>
      <ul className="absolute left-0 z-20 mt-1 max-h-72 w-max min-w-full overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-md">
        {[{ value: undefined, label: '전체' }, ...options].map((option) => (
          <li key={option.value ?? ''}>
            <Link
              href={hrefOf(option.value)}
              scroll={false}
              aria-current={option.value === current ? 'true' : undefined}
              className={cn(
                'block px-4 py-1.5 text-sm whitespace-nowrap',
                option.value === current
                  ? 'font-semibold text-blue-600'
                  : 'text-gray-600 hover:bg-gray-50',
              )}
            >
              {option.label ?? displayName(option.value ?? '')}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * 카드 위의 종류 탭, 검색·필터 줄, 건수·접수 상태·정렬 줄. 상태는 모두 주소에 있다. 검색은 백엔드 자동완성을 쓰는
 * `SearchCommand` 대신 GET 폼이다.
 */
export function ActivityListControls({
  query,
  filterGroups,
  totalCount,
}: {
  query: ActivityListQuery;
  filterGroups: ActivityFilterGroup[];
  totalCount: number;
}) {
  const tabLabel = ACTIVITY_TABS.find(({ key }) => key === query.tab)?.label ?? '전체';
  const searchLabel = `${query.tab === 'all' ? '대외활동·공모전' : tabLabel} 검색`;

  return (
    <div className="flex w-full flex-col gap-5">
      <nav className="flex items-center gap-5" aria-label="종류">
        {ACTIVITY_TABS.map(({ key, label }) => (
          <Link
            key={key}
            href={buildActivityListHref(query, { tab: key })}
            scroll={false}
            aria-current={key === query.tab ? 'page' : undefined}
          >
            <MenuItem state={key === query.tab ? 'current' : 'default'} className="text-lg">
              {label}
            </MenuItem>
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <form action="/activities" role="search" className="w-full md:w-60">
          {activityListParams({ ...query, page: 1, q: undefined }).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <SearchInput
            key={query.q}
            name="q"
            defaultValue={query.q}
            maxLength={100}
            placeholder={searchLabel}
            aria-label={searchLabel}
          />
        </form>
        {filterGroups.map((group) => (
          <FilterDropdown key={group.key} group={group} query={query} />
        ))}
        {filterGroups.length > 0 || query.q ? (
          <Link
            href={buildActivityListHref(query, { filters: {}, q: undefined })}
            scroll={false}
            className="flex h-9 items-center gap-1 px-4 text-sm text-gray-400 transition-colors hover:text-gray-600"
          >
            <span aria-hidden="true" className="icon-[lucide--rotate-cw] block h-4 w-4" />
            초기화
          </Link>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="font-bold text-gray-900">
          {tabLabel} {totalCount.toLocaleString('ko-KR')}건
        </p>
        <nav className="flex items-center gap-2" aria-label="접수 상태">
          {ACTIVITY_STATUSES.map(({ value, label }) => (
            <Link
              key={value}
              href={buildActivityListHref(query, { status: value })}
              scroll={false}
              aria-current={value === query.status ? 'true' : undefined}
              className={cn(
                'flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors',
                value === query.status
                  ? 'border-gray-700 bg-gray-700 font-medium text-white'
                  : 'border-gray-200 text-gray-600 hover:border-gray-400',
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <SortToggle
            options={[...ACTIVITY_SORTS]}
            current={query.sort}
            buildHref={(sort) => buildActivityListHref(query, { sort })}
          />
        </div>
      </div>
    </div>
  );
}
