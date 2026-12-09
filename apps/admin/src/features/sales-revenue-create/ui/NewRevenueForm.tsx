import { useState } from 'react';
import { Button, Select, cn } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import {
  useCreateSalesRevenue,
  useSalesRevenueOptions,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import { AD_PRODUCT_KIND } from '@/entities/sales-revenue/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { ContractPicker } from './ContractPicker';

const INPUT =
  'h-[30px] rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';
const SELECT = 'h-[30px] px-2 text-sm';

/**
 * 매출 기록 만들기 한 줄. 매출 표 맨 아래 `+ 새로 만들기` 와 리드 상세의 `+ 매출 추가` 가 함께 쓴다.
 *
 * - 회사: 상세에서는 그 리드·고객사로 정해져 있고(`salesLeadId`), 표에서는 회사명·이름을 적어 찾고 고른다.
 * - 종류는 광고상품이 아닌 첫 종류가 기본이다. 광고상품은 광고 계약을 고르고(금액은 계약의 결제 금액을 읽는다, `ContractPicker`),
 *   다른 종류는 금액을 적는다. 종류·상태 선택지는 매출 표에서 운영자가 고친 것을 쓴다.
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
  const { options } = useSalesRevenueOptions();
  const [name, setName] = useState('');
  const [leadKeyword, setLeadKeyword] = useState('');
  const [leadId, setLeadId] = useState('');
  // 고르기 전에는 비워 두고 선택지의 기본값(광고상품이 아닌 첫 종류, 첫 상태)을 쓴다. 선택지가 늦게 와도 맞는 값이 된다.
  const [pickedKind, setKind] = useState('');
  const [amount, setAmount] = useState('');
  const [pickedStatus, setStatus] = useState('');
  const [contractId, setContractId] = useState('');
  const leads = useSalesLeadSearch(fixedLeadId === undefined ? leadKeyword : '');
  const kind =
    pickedKind ||
    (options.kinds.find((option) => option.id !== AD_PRODUCT_KIND) ?? options.kinds[0])?.id ||
    '';
  const status = pickedStatus || options.statuses[0]?.id || '';
  const isAd = kind === AD_PRODUCT_KIND;

  const salesLeadId = fixedLeadId ?? (leadId ? Number(leadId) : undefined);
  const amountNumber = amount.trim() === '' ? null : Number(amount);
  const amountValid =
    amountNumber === null || (Number.isInteger(amountNumber) && amountNumber >= 0);
  const ready =
    name.trim() !== '' &&
    salesLeadId !== undefined &&
    kind !== '' &&
    (isAd ? contractId !== '' : amountValid);

  const reset = () => {
    setName('');
    setAmount('');
    setContractId('');
    setStatus('');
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
            ...(isAd ? { advertisementContractId: Number(contractId) } : { amount: amountNumber }),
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
          options={options.kinds.map((option) => ({ value: option.id, label: option.name }))}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setContractId('');
          }}
          className={cn(SELECT, 'w-28')}
        />
        {isAd ? (
          <ContractPicker value={contractId} onChange={setContractId} />
        ) : (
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
        )}
        <Select
          aria-label="상태"
          options={options.statuses.map((option) => ({ value: option.id, label: option.name }))}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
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
