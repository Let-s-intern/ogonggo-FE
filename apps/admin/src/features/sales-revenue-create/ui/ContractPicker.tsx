import { useState } from 'react';
import { Select, cn } from '@ogonggo/ui';
import { useContractSearch } from '@/entities/advertisement-contract/api/useAdvertisementContracts';
import { useSalesRevenues } from '@/entities/sales-revenue/api/useSalesRevenues';
import { formatCount } from '@/shared/lib/format';

const INPUT =
  'h-[30px] rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';

/**
 * 광고 계약 고르기. 계약은 그 리드에 연결한 회원의 것이 아닐 수 있어 계약 전체에서 회사명으로 찾는다(20건, 비우면 최근 계약).
 * 다른 매출 기록에 붙은 계약은 `이미 연결됨` 으로 적고 고를 수 없다. 새 매출 폼과 종류를 광고상품으로 바꾸는 창이 함께 쓴다.
 */
export function ContractPicker({
  value,
  onChange,
  exceptRevenueId,
}: {
  value: string;
  onChange: (contractId: string) => void;
  /** 이 매출 기록에 붙은 계약은 이미 연결됨으로 치지 않는다. */
  exceptRevenueId?: number;
}) {
  const [keyword, setKeyword] = useState('');
  const contracts = useContractSearch(keyword);
  const { data: revenues = [] } = useSalesRevenues();
  const taken = new Set(
    revenues
      .filter((revenue) => revenue.id !== exceptRevenueId)
      .map((revenue) => revenue.advertisementContractId),
  );

  return (
    <>
      <input
        aria-label="광고 계약 회사명 찾기"
        placeholder="계약 회사명 찾기"
        value={keyword}
        onChange={(event) => {
          setKeyword(event.target.value);
          onChange('');
        }}
        className={cn(INPUT, 'w-36')}
      />
      <Select
        aria-label="광고 계약"
        options={[
          { value: '', label: contracts.isFetching ? '찾는 중' : '광고 계약 고르기' },
          ...(contracts.data ?? []).map((contract) => ({
            value: String(contract.id),
            label: `${contract.companyName} · ${contract.recruitmentTitle} · ${
              contract.paymentAmount == null
                ? '결제 금액 없음'
                : `${formatCount(contract.paymentAmount)}원`
            }${taken.has(contract.id) ? ' · 이미 연결됨' : ''}`,
            disabled: taken.has(contract.id),
          })),
        ]}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-[30px] w-64 px-2 text-sm"
      />
    </>
  );
}
