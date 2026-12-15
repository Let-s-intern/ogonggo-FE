import { useState } from 'react';
import { Button, Select, cn } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useCreateSalesDeal, useSalesDealOptions } from '@/entities/sales-deal/api/useSalesDeals';
import type { CreateSalesDealRequest } from '@/entities/sales-deal/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

const INPUT =
  'h-[30px] rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';
const SELECT = 'h-[30px] px-2 text-sm';
/** 딜 설명 한도(서버 `memo` 2,000자). */
const DESCRIPTION_MAX = 2000;

/**
 * 딜 만들기 한 줄(PRD `prd-sales-deal.md` 3장). 매출 탭 딜 표 맨 아래 `+ 새로 만들기`, 리드 상세의 `+ 딜 추가`, 칸반 칸 맨 위의
 * `+ 딜 추가`(그 칸의 단계로 시작, `stageId`)가 함께 쓴다. 커스텀 칸반의 칸에서 열면 그 칸의 담당자·속성 값을 함께 보낸다
 * (`values`, 2026-12-14 사용자). 만들기 API 가 그 값을 받아 따로 고치지 않는다.
 *
 * - 리드: 딜은 리드·고객사 행 없이 만들 수 없어 먼저 고른다. 상세에서는 그 행으로 정해져 있고(`salesLeadId`), 표에서는
 *   회사명·이름을 적어 찾고 고른다.
 * - 딜 이름은 필수다. 단계(기본은 첫 단계)와 설명은 고른다(PRD `prd-sales-deal-contract-split.md` 1.2). 설명은 딜의 메모
 *   칸(`memo`)이고 화면 이름만 `설명` 이다. 담당자는 표에서 고친다. 금액·결제·기간은 딜에 연결하는 광고 계약이 가진다.
 *
 * 만들면 칸을 비우고 열어 둬 이어서 더할 수 있다. Esc 는 닫기다.
 */
export function NewDealForm({
  salesLeadId: fixedLeadId,
  stageId: initialStage = '',
  values,
  onClose,
}: {
  salesLeadId?: number;
  /** 처음 고른 단계. 없으면 첫 단계다. */
  stageId?: string;
  /** 만들 때 함께 보낼 값(담당자, 사용자 정의 값). 단계는 폼에서 고른 값이 이긴다. */
  values?: Omit<CreateSalesDealRequest, 'salesLeadId' | 'name' | 'memo'>;
  onClose: () => void;
}) {
  const create = useCreateSalesDeal();
  const { options } = useSalesDealOptions();
  const [leadKeyword, setLeadKeyword] = useState('');
  const [leadId, setLeadId] = useState('');
  const [name, setName] = useState('');
  // 고르기 전에는 비워 두고 첫 단계를 쓴다. 선택지가 늦게 와도 맞는 값이 된다.
  const [pickedStage, setStage] = useState(initialStage);
  const [description, setDescription] = useState('');
  const leads = useSalesLeadSearch(fixedLeadId === undefined ? leadKeyword : '');
  const stageId = pickedStage || options.stages[0]?.id || '';

  const salesLeadId = fixedLeadId ?? (leadId ? Number(leadId) : undefined);
  const ready = salesLeadId !== undefined && name.trim() !== '' && stageId !== '';

  const reset = () => {
    setName('');
    setStage(initialStage);
    setDescription('');
  };

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || create.isPending || salesLeadId === undefined) return;
        create.mutate(
          { ...values, salesLeadId, name: name.trim(), stageId, memo: description.trim() || null },
          { onSuccess: reset },
        );
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {fixedLeadId === undefined ? (
          <>
            <input
              autoFocus
              aria-label="리드·고객사 찾기"
              placeholder="리드·고객사 찾기"
              value={leadKeyword}
              onChange={(event) => {
                setLeadKeyword(event.target.value);
                setLeadId('');
              }}
              className={cn(INPUT, 'w-40')}
            />
            <Select
              aria-label="리드·고객사"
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
        <input
          autoFocus={fixedLeadId !== undefined}
          aria-label="딜 이름"
          placeholder="딜 이름"
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={cn(INPUT, 'w-48')}
        />
        <Select
          aria-label="단계"
          options={options.stages.map((option) => ({ value: option.id, label: option.name }))}
          value={stageId}
          onChange={(event) => setStage(event.target.value)}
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
      <textarea
        aria-label="설명"
        placeholder="설명"
        rows={2}
        maxLength={DESCRIPTION_MAX}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        className="rounded border border-gray-300 px-2 py-1 text-sm outline-none focus:border-blue-500"
      />
      {create.isError ? (
        <p className="text-xs text-red-600">
          {serverErrorMessage(create.error) ?? '딜을 만들지 못했습니다.'}
        </p>
      ) : null}
    </form>
  );
}
