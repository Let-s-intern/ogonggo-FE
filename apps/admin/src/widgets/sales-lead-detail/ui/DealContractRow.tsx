import { useState } from 'react';
import { Button } from '@ogonggo/ui';
import { enumLabel } from '@ogonggo/api/src/admin';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { AdContractCreateModal } from '@/features/ad-contract-create';

/**
 * 펼친 딜의 `광고 계약` 줄(PRD `prd-ad-contract-from-deal.md` 프론트 1번, LC-3730). 딜 하나에 계약 하나다. 연결한 계약이 없으면
 * `광고 계약 만들기` 로 딜 값을 채운 계약을 만들어 연결한다.
 */
export function DealContractRow({ deal }: { deal: SalesDeal }) {
  const [creating, setCreating] = useState(false);
  const contract = deal.advertisementContract;

  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-start">
      <dt className="truncate px-2 py-[7px] text-sm text-gray-500">광고 계약</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-2 px-2 py-1 text-sm">
        {contract ? (
          <span className="min-w-0 text-gray-900">
            #{contract.id} {contract.companyName} · {contract.recruitmentTitle} (
            {enumLabel('AdvertisementContractStatus', contract.status)})
          </span>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
            광고 계약 만들기
          </Button>
        )}
      </dd>
      {creating ? <AdContractCreateModal deal={deal} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
