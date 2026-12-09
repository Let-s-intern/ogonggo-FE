import { useState } from 'react';
import { Button, Select, cn } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useCreateManualContract } from '@/entities/sales-revenue/api/useRevenueContracts';
import {
  CONTRACT_STATUS_OPTIONS,
  type ContractStatus,
  type RevenueContract,
} from '@/entities/sales-revenue/model/revenueContract';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

const INPUT =
  'h-[30px] rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';
const SELECT = 'h-[30px] px-2 text-sm';

/**
 * 광고 계약 직접 추가 작은 폼(PRD `prd-sales-contract-revenue.md` 3장). 매출 표 맨 아래 `+ 새로 만들기`, 리드 상세의
 * `+ 계약 직접 추가`, 광고 계약 목록의 `직접 추가` 가 함께 쓴다.
 *
 * - 회사: 회사명을 적거나 리드·고객사를 찾아 고른다. 리드를 고르고 회사명을 비우면 그 행의 회사명으로 만든다. 리드 상세에서는
 *   그 행으로 정해져 있다(`salesLead`).
 * - 계약 이름은 필수다. 금액·상태(기본 신청)·기간·메모는 고른다.
 *
 * 만들면 칸을 비우고 열어 둬 이어서 더할 수 있다(`onCreated` 를 주면 그것을 부른다). Esc 는 닫기다.
 */
export function ManualContractForm({
  salesLead: fixedLead,
  onClose,
  onCreated,
}: {
  salesLead?: { id: number; companyName: string };
  onClose: () => void;
  onCreated?: (contract: RevenueContract) => void;
}) {
  const create = useCreateManualContract();
  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [leadKeyword, setLeadKeyword] = useState('');
  const [leadId, setLeadId] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<ContractStatus>('REQUESTED');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [memo, setMemo] = useState('');
  const leads = useSalesLeadSearch(fixedLead ? '' : leadKeyword);
  const picked = fixedLead ?? leads.data?.items.find((lead) => String(lead.id) === leadId);

  const company = companyName.trim() || picked?.companyName || '';
  const amountNumber = amount.trim() === '' ? null : Number(amount);
  const amountValid =
    amountNumber === null || (Number.isInteger(amountNumber) && amountNumber >= 0);
  const periodValid = !start || !end || start <= end;
  const ready = title.trim() !== '' && company !== '' && amountValid && periodValid;

  const reset = () => {
    setTitle('');
    setAmount('');
    setStart('');
    setEnd('');
    setMemo('');
  };

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || create.isPending) return;
        create.mutate(
          {
            companyName: company,
            recruitmentTitle: title.trim(),
            status,
            paymentAmount: amountNumber,
            periodStartDate: start || null,
            periodEndDate: end || null,
            memo: memo.trim() || null,
            salesLeadId: picked?.id ?? null,
          },
          {
            onSuccess: (created) => {
              reset();
              onCreated?.(created);
            },
          },
        );
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          aria-label="계약 이름"
          placeholder="계약 이름"
          maxLength={255}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={cn(INPUT, 'w-48')}
        />
        {fixedLead ? null : (
          <>
            <input
              aria-label="회사명"
              placeholder={picked ? picked.companyName : '회사명'}
              maxLength={150}
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              className={cn(INPUT, 'w-36')}
            />
            <input
              aria-label="연결할 리드·고객사 찾기"
              placeholder="리드·고객사 찾기(선택)"
              value={leadKeyword}
              onChange={(event) => {
                setLeadKeyword(event.target.value);
                setLeadId('');
              }}
              className={cn(INPUT, 'w-40')}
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
                    : '연결 안 함',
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
        )}
        <input
          aria-label="결제 금액(원)"
          placeholder="결제 금액(원)"
          type="number"
          min={0}
          step={1}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={cn(INPUT, 'w-32', !amountValid && 'border-red-400')}
        />
        <Select
          aria-label="상태"
          options={CONTRACT_STATUS_OPTIONS.map((option) => ({
            value: option.id,
            label: option.name,
          }))}
          value={status}
          onChange={(event) => setStatus(event.target.value as ContractStatus)}
          className={cn(SELECT, 'w-28')}
        />
        <span className="flex items-center gap-1">
          <input
            type="date"
            aria-label="기간 시작일"
            value={start}
            max={end || undefined}
            onChange={(event) => setStart(event.target.value)}
            className={cn(INPUT, 'w-36')}
          />
          <span className="text-sm text-gray-400">~</span>
          <input
            type="date"
            aria-label="기간 종료일"
            value={end}
            min={start || undefined}
            onChange={(event) => setEnd(event.target.value)}
            className={cn(INPUT, 'w-36', !periodValid && 'border-red-400')}
          />
        </span>
        <input
          aria-label="메모"
          placeholder="메모"
          maxLength={2000}
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
          className={cn(INPUT, 'w-48')}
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
          {serverErrorMessage(create.error) ?? '계약을 추가하지 못했습니다.'}
        </p>
      ) : null}
    </form>
  );
}
