import { useRef, useState } from 'react';
import { Button, Input } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useChangeContractSalesLead } from '@/entities/sales-revenue/api/useRevenueContracts';
import type { RevenueContract } from '@/entities/sales-revenue/model/revenueContract';
import { Popover } from '@/shared/ui/Popover';

/**
 * 매출 표의 리드 칸. 붙은 리드·고객사 행(회사명과 담당자 이름)을 누르면 그 상세가 뜨고, `바꾸기` 로 직접 고른다(모든 계약).
 *
 * 광고 신청 계약은 고른 행이 없으면 계약 회원을 연결 회원으로 둔 행을 보이고 `회원 연결` 이라 적는다. 고른 연결을 지우면 회원
 * 연결로 돌아간다. 고르기는 서버 검색(`useSalesLeadSearch`, 20건)이다.
 */
export function LeadLinkCell({
  row,
  onOpenLead,
  onError,
}: {
  row: RevenueContract;
  onOpenLead: (salesLeadId: number) => void;
  onError: (error: unknown) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const change = useChangeContractSalesLead();
  const found = useSalesLeadSearch(open ? keyword : '');
  const { salesLead } = row;

  const save = (salesLeadId: number | null) => {
    onError(null);
    change.mutate({ id: row.id, salesLeadId }, { onError });
    setOpen(false);
  };

  return (
    <div className="group/lead flex min-h-[34px] items-start gap-1 px-2 py-[7px] text-sm">
      {salesLead ? (
        <button
          type="button"
          title="눌러서 리드·고객사 상세 열기"
          onClick={() => onOpenLead(salesLead.id)}
          className="min-w-0 flex-1 text-left hover:underline"
        >
          <span className="line-clamp-2 break-words">
            {salesLead.companyName}
            {salesLead.name ? <span className="text-gray-500"> {salesLead.name}</span> : null}
          </span>
          {salesLead.matchedBy === 'MEMBER' ? (
            <span className="block text-xs text-gray-400">회원 연결</span>
          ) : null}
        </button>
      ) : (
        <span className="flex-1 text-gray-400">{change.isPending ? '바꾸는 중' : '연결 없음'}</span>
      )}
      <button
        ref={anchor}
        type="button"
        onClick={() => {
          setKeyword(row.companyName);
          setOpen(true);
        }}
        className="shrink-0 rounded px-1 text-xs text-blue-500 opacity-0 group-hover/lead:opacity-100 hover:bg-blue-50 focus:opacity-100"
      >
        바꾸기
      </button>
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)} className="w-80 p-3">
          <div className="flex flex-col gap-2 text-sm">
            <Input
              aria-label="리드·고객사 찾기"
              className="h-9 text-sm"
              placeholder="회사명·이름·이메일"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              autoFocus
            />
            <ul className="flex max-h-56 flex-col overflow-y-auto">
              {(found.data?.items ?? []).map((lead) => (
                <li key={lead.id}>
                  <button
                    type="button"
                    className="w-full rounded px-2 py-1.5 text-left hover:bg-gray-50"
                    onClick={() => save(lead.id)}
                  >
                    <span className="text-gray-900">{salesLeadDisplayName(lead)}</span>
                    {lead.email ? (
                      <span className="block text-xs text-gray-500">{lead.email}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {keyword.trim() && !found.isFetching && (found.data?.items.length ?? 0) === 0 ? (
                <li className="px-2 py-1.5 text-xs text-gray-500">맞는 행이 없어요.</li>
              ) : null}
            </ul>
            {row.salesLeadId !== null ? (
              <div className="border-t border-gray-100 pt-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => save(null)}>
                  {row.source === 'APPLICATION_FORM' ? '연결 지우기(회원 연결로)' : '연결 지우기'}
                </Button>
              </div>
            ) : null}
          </div>
        </Popover>
      ) : null}
    </div>
  );
}
