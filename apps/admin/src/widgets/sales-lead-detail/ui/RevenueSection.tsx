import { useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Callout } from '@ogonggo/ui';
import { CONTRACT_STATUS_TONE } from '@/entities/advertisement-contract/lib/contract';
import { useRevenueContracts } from '@/entities/sales-revenue/api/useRevenueContracts';
import { summarize } from '@/entities/sales-revenue/model/revenueAggregate';
import {
  contractStatusName,
  revenueSourceName,
} from '@/entities/sales-revenue/model/revenueContract';
import { ManualContractForm } from '@/features/manual-contract-create';
import { formatCount } from '@/shared/lib/format';

/**
 * 상세의 계약 매출 칸(PRD `prd-sales-contract-revenue.md` 3장). 이 리드·고객사 행에 연결된 광고 신청·직접 추가 계약(저장한 연결과
 * 회원 연결 모두)과 매출 합계(승인 계약의 결제 금액)를 보이고, 작은 폼으로 이 행에 연결된 계약을 직접 추가한다. 줄을 누르면
 * 계약 상세가 새 탭으로 열린다.
 *
 * 매출 화면과 같은 목록을 읽어 이 행의 것만 고른다. 위의 `유료 광고 신청` 칸은 세일즈 보드 규칙(회원 연결한 광고 신청)이라
 * 같은 계약이 두 칸에 함께 보일 수 있다.
 */
export function RevenueSection({ lead }: { lead: { id: number; companyName: string } }) {
  const { data: contracts = [], isPending, isError } = useRevenueContracts();
  const [adding, setAdding] = useState(false);
  const rows = contracts.filter((contract) => contract.salesLead?.id === lead.id);
  const summary = summarize(rows);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-bold text-gray-900">계약 매출 {rows.length}</h3>
        {summary.revenueCount > 0 ? (
          <span className="text-sm text-gray-500">매출 합계 {formatCount(summary.revenue)}원</span>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={adding}
          onClick={() => setAdding((open) => !open)}
          className="ml-auto"
        >
          + 계약 직접 추가
        </Button>
      </div>
      {adding ? (
        <div className="rounded-md border border-gray-200 p-2">
          <ManualContractForm salesLead={lead} onClose={() => setAdding(false)} />
        </div>
      ) : null}
      {isError ? (
        <Callout tone="error">계약을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">연결된 계약이 없습니다.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
          {rows.map((contract) => (
            <li key={contract.id}>
              <Link
                to={`/business/advertisement-contracts/${contract.id}`}
                target="_blank"
                className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-gray-50"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold text-gray-900">
                    {contract.recruitmentTitle}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                    <Badge tone={CONTRACT_STATUS_TONE[contract.status]}>
                      {contractStatusName(contract.status)}
                    </Badge>
                    <span>{revenueSourceName(contract.source)}</span>
                    {contract.salesLead?.matchedBy === 'MEMBER' ? <span>· 회원 연결</span> : null}
                    {contract.periodStartDate || contract.periodEndDate ? (
                      <span>
                        · {contract.periodStartDate ?? ''} ~ {contract.periodEndDate ?? ''}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-gray-900">
                  {contract.paymentAmount == null
                    ? '금액 없음'
                    : `${formatCount(contract.paymentAmount)}원`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
