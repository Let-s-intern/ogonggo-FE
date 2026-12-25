import { useState } from 'react';
import { Callout, Input, cn } from '@ogonggo/ui';
import {
  useCompanySearch,
  type LinkableCompany,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { formatCount } from '@/shared/lib/format';
import { useDebouncedValue } from '@/shared/lib/useDebouncedValue';

export interface CompanyPickerProps {
  /** 처음 검색어. 고른 공고의 회사명을 넣어 두면 바로 후보가 보인다. */
  initialKeyword?: string;
  selected: LinkableCompany | null;
  onSelect: (company: LinkableCompany) => void;
}

/**
 * 기업관 회사 검색과 고르기. 서버가 이름·법인명·별칭에서 찾는다. 기업관에 없는 회사는 여기서 만들 수 없다 —
 * 회사의 등록은 운영 DB 에서만 한다.
 *
 * 입력하는 대로 찾는다(잠깐 멈추면 조회). 전에는 `검색` 버튼을 눌러야 해서, 공고 회사명 그대로는 대개 결과가 없는 이 화면에서
 * 이름을 줄여 볼 때마다 버튼을 다시 눌러야 했다(사용자 요청, 2026-12-26).
 */
export function CompanyPicker({ initialKeyword = '', selected, onSelect }: CompanyPickerProps) {
  const [draft, setDraft] = useState(initialKeyword);
  const keyword = useDebouncedValue(draft.trim(), 250);
  const { data, isFetching, isError } = useCompanySearch(keyword);
  const companies = data?.items ?? [];
  // 입력이 멈추기를 기다리는 중이거나 조회 중이다. 그동안은 `없습니다` 를 띄우지 않는다.
  const searching = draft.trim() !== keyword || isFetching;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 icon-[lucide--search] size-4 -translate-y-1/2 text-gray-400"
        />
        <Input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          // 모달 안에서 Enter 가 바깥 폼을 내지 않게 한다. 검색은 입력만으로 된다.
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
            }
          }}
          placeholder="기업관 회사 이름·법인명·별칭"
          aria-label="기업관 회사 검색"
          className="h-9 w-full pl-9 text-sm"
        />
      </div>
      {isError ? <Callout tone="error">회사를 찾지 못했습니다.</Callout> : null}
      {draft.trim() === '' ? (
        <p className="py-2 text-sm text-gray-500">연결할 기업관 회사 이름을 입력해 주세요.</p>
      ) : companies.length === 0 ? (
        <p className="py-2 text-sm text-gray-500">
          {searching
            ? '찾는 중…'
            : isError
              ? null
              : `'${keyword}'에 맞는 기업관 회사가 없습니다. 이름을 줄여서 다시 찾아 보세요(예: 'LG유플러스(주)' → 'LG'). 기업관에 없는 회사는 연결하지 않고 둡니다.`}
        </p>
      ) : (
        <ul
          role="radiogroup"
          aria-label="기업관 회사"
          className="max-h-56 divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200"
        >
          {companies.map((company) => {
            const checked = selected?.companyId === company.companyId;
            return (
              <li key={company.companyId}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => onSelect(company)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm',
                    checked ? 'bg-blue-50' : 'hover:bg-gray-50',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{company.name}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {company.legalName ?? '-'} · 회사 번호 {company.companyId}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-gray-500">
                    연결된 공고 {formatCount(company.linkedJobCount)}건
                    <span
                      aria-hidden="true"
                      className={cn(
                        'icon-[lucide--check] size-4 text-blue-500',
                        !checked && 'invisible',
                      )}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
