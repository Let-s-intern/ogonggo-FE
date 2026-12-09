import { useState } from 'react';
import { Button, Select, cn } from '@ogonggo/ui';
import { useContractSearch } from '@/entities/advertisement-contract/api/useAdvertisementContracts';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import {
  useCreateSalesRevenue,
  useSalesRevenues,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import {
  SALES_REVENUE_KIND_OPTIONS,
  SALES_REVENUE_STATUS_OPTIONS,
  type SalesRevenueKind,
  type SalesRevenueStatus,
} from '@/entities/sales-revenue/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';

const INPUT =
  'h-[30px] rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';
const SELECT = 'h-[30px] px-2 text-sm';

/**
 * 매출 기록 만들기 한 줄. 매출 표 맨 아래 `+ 새로 만들기` 와 리드 상세의 `+ 매출 추가` 가 함께 쓴다.
 *
 * - 연결 행: 상세에서는 그 리드·고객사로 정해져 있고(`salesLeadId`), 표에서는 회사명·이름을 적어 찾고 고른다.
 * - 종류는 기타가 기본이다. 기타는 금액을 적고, 광고상품은 광고 계약을 고른다(금액은 계약의 결제 금액을 읽는다). 계약은 그
 *   리드에 연결한 회원의 것이 아닐 수 있어 계약 전체에서 회사명으로 찾는다. 다른 매출 기록에 붙은 계약은 고를 수 없다.
 *
 * 만들면 칸을 비우고 열어 둬 이어서 더할 수 있다. Esc 는 닫기다.
 */
export function NewRevenueForm({
  salesLeadId: fixedLeadId,
  onClose,
}: {
  salesLeadId?: number;
  onClose: () => void;
}) {
  const create = useCreateSalesRevenue();
  const { data: revenues = [] } = useSalesRevenues();
  const [name, setName] = useState('');
  const [leadKeyword, setLeadKeyword] = useState('');
  const [leadId, setLeadId] = useState('');
  const [kind, setKind] = useState<SalesRevenueKind>('OTHER');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<SalesRevenueStatus>('NOT_STARTED');
  const [contractKeyword, setContractKeyword] = useState('');
  const [contractId, setContractId] = useState('');
  const leads = useSalesLeadSearch(fixedLeadId === undefined ? leadKeyword : '');
  const contracts = useContractSearch(kind === 'AD_PRODUCT' ? contractKeyword : '');
  const taken = new Set(revenues.map((revenue) => revenue.advertisementContractId));

  const salesLeadId = fixedLeadId ?? (leadId ? Number(leadId) : undefined);
  const amountNumber = amount.trim() === '' ? null : Number(amount);
  const amountValid =
    amountNumber === null || (Number.isInteger(amountNumber) && amountNumber >= 0);
  const ready =
    name.trim() !== '' &&
    salesLeadId !== undefined &&
    (kind === 'OTHER' ? amountValid : contractId !== '');

  const reset = () => {
    setName('');
    setAmount('');
    setContractId('');
    setStatus('NOT_STARTED');
  };

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || create.isPending || salesLeadId === undefined) return;
        create.mutate(
          {
            kind,
            salesLeadId,
            name: name.trim(),
            status,
            ...(kind === 'OTHER'
              ? { amount: amountNumber }
              : { advertisementContractId: Number(contractId) }),
          },
          { onSuccess: reset },
        );
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          aria-label="이름"
          placeholder="이름(딜 이름)"
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={cn(INPUT, 'w-48')}
        />
        {fixedLeadId === undefined ? (
          <>
            <input
              aria-label="연결할 리드·고객사 찾기"
              placeholder="리드·고객사 찾기"
              value={leadKeyword}
              onChange={(event) => {
                setLeadKeyword(event.target.value);
                setLeadId('');
              }}
              className={cn(INPUT, 'w-36')}
            />
            <Select
              aria-label="연결할 리드·고객사"
              options={[
                {
                  value: '',
                  label: leadKeyword.trim()
                    ? leads.isFetching
                      ? '찾는 중'
                      : `${leads.data?.items.length ?? 0}건 중 고르기`
                    : '회사명·이름을 적어 찾기',
                },
                ...(leads.data?.items ?? []).map((lead) => ({
                  value: String(lead.id),
                  label: salesLeadDisplayName(lead),
                })),
              ]}
              value={leadId}
              onChange={(event) => setLeadId(event.target.value)}
              className={cn(SELECT, 'w-52')}
            />
          </>
        ) : null}
        <Select
          aria-label="종류"
          options={SALES_REVENUE_KIND_OPTIONS}
          value={kind}
          onChange={(event) => setKind(event.target.value as SalesRevenueKind)}
          className={cn(SELECT, 'w-28')}
        />
        {kind === 'OTHER' ? (
          <input
            aria-label="금액(원)"
            placeholder="금액(원)"
            type="number"
            min={0}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={cn(INPUT, 'w-32', !amountValid && 'border-red-400')}
          />
        ) : (
          <>
            <input
              aria-label="광고 계약 회사명 찾기"
              placeholder="계약 회사명 찾기"
              value={contractKeyword}
              onChange={(event) => {
                setContractKeyword(event.target.value);
                setContractId('');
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
              value={contractId}
              onChange={(event) => setContractId(event.target.value)}
              className={cn(SELECT, 'w-64')}
            />
          </>
        )}
        <Select
          aria-label="상태"
          options={[...SALES_REVENUE_STATUS_OPTIONS]}
          value={status}
          onChange={(event) => setStatus(event.target.value as SalesRevenueStatus)}
          className={cn(SELECT, 'w-32')}
        />
        <Button type="submit" size="sm" disabled={!ready || create.isPending}>
          {create.isPending ? '추가 중' : '추가'}
        </Button>
        <button
          type="button"
          onClick={onClose}
          className="h-7 rounded px-2 text-xs text-gray-500 hover:bg-gray-100"
        >
          닫기
        </button>
      </div>
      {create.isError ? (
        <p className="text-xs text-red-600">
          {serverErrorMessage(create.error) ?? '매출 기록을 만들지 못했습니다.'}
        </p>
      ) : null}
    </form>
  );
}
