import { type FormEvent, useState } from 'react';
import { Button, Callout, Input, cn } from '@ogonggo/ui';
import {
  useCompanySearch,
  type LinkableCompany,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { formatCount } from '@/shared/lib/format';

export interface CompanyPickerProps {
  /** 처음 검색어. 고른 공고의 회사명을 넣어 두면 바로 후보가 보인다. */
  initialKeyword?: string;
  selected: LinkableCompany | null;
  onSelect: (company: LinkableCompany) => void;
}

/**
 * 기업관 회사 검색과 고르기. 서버가 이름·법인명·별칭에서 찾는다. 기업관에 없는 회사는 여기서 만들 수 없다 —
 * 회사의 등록은 운영 DB 에서만 한다.
 */
export function CompanyPicker({ initialKeyword = '', selected, onSelect }: CompanyPickerProps) {
  const [draft, setDraft] = useState(initialKeyword);
  const [keyword, setKeyword] = useState(initialKeyword.trim());
  const { data, isFetching, isError } = useCompanySearch(keyword);
  const companies = data?.items ?? [];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // 모달 안의 폼이라 바깥 폼으로 올라가지 않게 한다.
    event.stopPropagation();
    setKeyword(draft.trim());
  };

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={submit} className="flex items-center gap-2">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="기업관 회사 이름·법인명·별칭"
          aria-label="기업관 회사 검색"
          className="h-9 flex-1 text-sm"
        />
        <Button type="submit" size="sm" variant="secondary">
          검색
        </Button>
      </form>
      {isError ? <Callout tone="error">회사를 찾지 못했습니다.</Callout> : null}
      {keyword === '' ? (
        <p className="py-2 text-sm text-gray-500">연결할 기업관 회사를 검색해 주세요.</p>
      ) : !isFetching && !isError && companies.length === 0 ? (
        <p className="py-2 text-sm text-gray-500">
          '{keyword}'에 맞는 기업관 회사가 없습니다. 기업관에 없는 회사는 연결하지 않고 둡니다.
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
                  <span className="shrink-0 text-xs text-gray-500">
                    연결된 공고 {formatCount(company.linkedJobCount)}건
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
