import { useState } from 'react';
import { Badge, Button, Callout, Input } from '@ogonggo/ui';
import type { AdminSalesLeadDetailResponse } from '@ogonggo/api/src/admin';
import {
  useReplaceSalesLeadFromDetail,
  useSalesLeadSearch,
} from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadKindLabel } from '@/entities/sales-lead/model/labels';
import { toReplaceRequest, valuesFrom } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { normalizeCompanyName } from '@/shared/lib/companyName';

/**
 * 같은 회사 사람 추가. 이미 등록된 리드·고객사를 찾아 고르면 그 행의 회사명을 이 사람의 회사명으로 바꿔 같은 회사
 * 담당자로 묶는다. 회사는 글자로만 있어(`sales_lead.company_name`) 묶는 것이 곧 회사명을 맞추는 것이다.
 *
 * - 고르면 확인 없이 바로 바꾼다. 잘못 묶었으면 그 사람 상세에서 회사명을 되돌리면 된다.
 * - 바꿀 때 그 행의 상세를 서버에서 새로 읽어 회사명만 바꾼 본문을 보낸다(PUT 이 통째로 바꿔 나머지 칸을 지키려고).
 * - 이 사람 자신과 이미 같은 회사(`normalizeCompanyName` 이 같다)인 사람은 결과에 두되 누를 수 없다. 빼 버리면 찾는
 *   사람이 왜 없는지 알 수 없다.
 * - 찾는 사람이 없으면 아래 `새로 입력해서 추가` 로 회사명을 고정한 새 입력 폼을 연다.
 * - Esc 는 이 검색만 닫는다. 위로 올리면 상세 모달까지 닫힌다.
 */
export function ColleagueSearch({
  lead,
  onAddNew,
  onClose,
}: {
  lead: AdminSalesLeadDetailResponse;
  onAddNew: () => void;
  onClose: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const { data, isFetching } = useSalesLeadSearch(keyword);
  const attach = useReplaceSalesLeadFromDetail();
  const companyKey = normalizeCompanyName(lead.companyName);
  const results = keyword.trim() ? (data?.items ?? []) : [];

  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-200 p-3">
      <Input
        autoFocus
        aria-label="같은 회사로 묶을 사람 찾기"
        placeholder="이름이나 회사명으로 찾기"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        className="h-9 px-3 text-sm"
      />
      {keyword.trim() && results.length === 0 && !isFetching ? (
        <p className="text-sm text-gray-500">찾는 리드·고객사가 없습니다.</p>
      ) : null}
      {results.length > 0 ? (
        <ul className="flex max-h-64 flex-col divide-y divide-gray-200 overflow-y-auto rounded-md border border-gray-200">
          {results.map((row) => {
            const already =
              row.id === lead.id || normalizeCompanyName(row.companyName) === companyKey;
            const attaching = attach.isPending && attach.variables?.salesLeadId === row.id;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  disabled={already || attach.isPending}
                  onClick={() =>
                    attach.mutate(
                      {
                        salesLeadId: row.id,
                        toBody: (detail) =>
                          toReplaceRequest({
                            ...valuesFrom(detail),
                            companyName: lead.companyName,
                          }),
                      },
                      { onSuccess: onClose },
                    )
                  }
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left enabled:hover:bg-gray-50 disabled:cursor-not-allowed"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-sm font-semibold text-gray-900">
                      {row.name ?? '-'}
                    </span>
                    <span className="truncate text-sm text-gray-500">{row.companyName}</span>
                    <Badge tone={row.kind === 'CUSTOMER' ? 'main' : 'neutral'}>
                      {salesLeadKindLabel(row.kind)}
                    </Badge>
                  </span>
                  <span className="shrink-0 text-xs text-gray-500">
                    {already ? '이미 같은 회사' : attaching ? '묶는 중' : (row.title ?? '')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {attach.isError ? (
        <Callout tone="error">
          {serverErrorMessage(attach.error) ??
            '같은 회사로 묶지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
        </Callout>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>
          닫기
        </Button>
        <Button size="sm" variant="secondary" onClick={onAddNew}>
          새로 입력해서 추가
        </Button>
      </div>
    </div>
  );
}
