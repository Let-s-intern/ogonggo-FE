import { useRef, useState } from 'react';
import { Input } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useUpdateSalesDeal } from '@/entities/sales-deal/api/useSalesDeals';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { Popover } from '@/shared/ui/Popover';

/**
 * 딜 표의 리드 칸. 붙은 리드·고객사 행(회사명과 담당자 이름)을 누르면 그 상세가 뜨고, `바꾸기` 로 다른 행을 고른다. 딜은 리드
 * 없이 두지 않아 연결을 지우는 단추는 없다. 고르기는 서버 검색(`useSalesLeadSearch`, 20건)이다.
 */
export function LeadLinkCell({
  row,
  onOpenLead,
  onError,
}: {
  row: SalesDeal;
  onOpenLead: (salesLeadId: number) => void;
  onError: (error: unknown) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const change = useUpdateSalesDeal();
  const found = useSalesLeadSearch(open ? keyword : '');
  const { salesLead } = row;

  const save = (salesLeadId: number) => {
    onError(null);
    change.mutate({ id: row.id, fields: { salesLeadId } }, { onError });
    setOpen(false);
  };

  return (
    <div className="group/lead flex min-h-[34px] items-start gap-1 px-2 py-[7px] text-sm">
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
        {change.isPending ? <span className="block text-xs text-gray-400">바꾸는 중</span> : null}
      </button>
      <button
        ref={anchor}
        type="button"
        onClick={() => {
          setKeyword(salesLead.companyName);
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
          </div>
        </Popover>
      ) : null}
    </div>
  );
}
