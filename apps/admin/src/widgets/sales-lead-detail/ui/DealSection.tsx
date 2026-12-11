import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Callout, cn } from '@ogonggo/ui';
import {
  useDeleteSalesDeal,
  useSalesDealOptions,
  useSalesDealTableEditor,
  useSalesDeals,
} from '@/entities/sales-deal/api/useSalesDeals';
import { summarize } from '@/entities/sales-deal/model/aggregate';
import {
  type SalesDeal,
  type SalesDealOptions,
  stageName,
} from '@/entities/sales-deal/model/types';
import { useSalesManagerOptions } from '@/entities/sales-lead/api/useSalesLeads';
import { PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { NewDealForm } from '@/features/sales-deal-create';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';
import {
  LEAD_KEY,
  dealCellDisplay,
  dealColumns,
  useDealCellSaver,
} from '@/widgets/sales-deal-table';
import { DealContractRow } from './DealContractRow';

/** 펼친 딜에서 고치지 않는 칸. 리드는 이 상세가 곧 그 리드이고, 옛 딜 id 는 가져오기용 읽기 칸이다. */
const HIDDEN_KEYS = new Set([LEAD_KEY, 'legacyId']);

/**
 * 상세의 딜 칸(PRD `prd-sales-deal.md` 3장, `prd-sales-deal-board.md` 6장). 이 리드·고객사 행에 붙은 딜(이름, 단계, 금액, 결제
 * 완료)과 매출·미결제 합계를 보이고, 작은 폼으로 이 행에 딜을 더한다.
 *
 * 딜 상세 페이지는 따로 없다. 줄을 누르면 그 자리에서 펼쳐지고 이름, 단계, 기간, 담당자, 금액, 결제 완료, 결제일, 메모, 사용자
 * 속성을 노션 페이지 속성처럼 고친다. 저장 규칙은 딜 표와 같다(`useDealCellSaver`). 맨 아래 `광고 계약` 줄은 딜에 연결한 광고 계약이다
 * (`DealContractRow`, LC-3730). 칸반 카드나 딜 표의 `열기` 로 들어오면
 * (`openDealId`, 주소 `?deal=`) 그 딜이 펼쳐진 채 강조되고 보이는 곳으로 스크롤된다.
 *
 * 딜 보기(`dealOnly`, 주소 `?deal=` 만, 2026-12-09 사용자)에서는 그 딜 하나만 펼친 채 보이고 개수·합계·딜 추가를 감춘다. 펼친
 * 딜 아래 `딜 지우기` 로 지운다(지우면 `onDealDeleted`).
 *
 * 딜 목록 전체를 읽어 이 행의 것만 고른다. 매출은 결제 완료 딜, 미결제는 결제 완료가 아니고 미결제에서 빼는 단계도 아닌
 * 딜의 합이다.
 */
export function DealSection({
  lead,
  openDealId,
  dealOnly = false,
  onDealDeleted,
}: {
  lead: { id: number };
  openDealId?: number;
  /** 딜 보기. `openDealId` 의 딜 하나만 펼친 채 보인다. */
  dealOnly?: boolean;
  onDealDeleted?: (salesDealId: number) => void;
}) {
  const { data: deals = [], isPending, isError } = useSalesDeals();
  const { options } = useSalesDealOptions();
  const [adding, setAdding] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(openDealId ?? null);
  const rows = deals.filter(
    (deal) => deal.salesLeadId === lead.id && (!dealOnly || deal.id === openDealId),
  );
  const summary = summarize(rows, options);

  if (dealOnly) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-bold text-gray-900">딜</h3>
        {isError ? (
          <Callout tone="error">딜을 불러오지 못했습니다.</Callout>
        ) : isPending ? (
          <p className="text-sm text-gray-500">불러오는 중입니다.</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500">
            이 리드에 그 딜이 없습니다. 지웠거나 옮긴 딜이에요.
          </p>
        ) : (
          <ul className="flex flex-col rounded-md border border-gray-200">
            <DealItem
              deal={rows[0]!}
              options={options}
              expanded
              highlighted={false}
              onToggle={() => {}}
              onDeleted={onDealDeleted}
            />
          </ul>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-bold text-gray-900">딜 {rows.length}</h3>
        {rows.length > 0 ? (
          <span className="text-sm text-gray-500">
            매출 {formatCount(summary.revenue)}원 · 미결제 {formatCount(summary.unpaid)}원
          </span>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={adding}
          onClick={() => setAdding((open) => !open)}
          className="ml-auto"
        >
          + 딜 추가
        </Button>
      </div>
      {adding ? (
        <div className="rounded-md border border-gray-200 p-2">
          <NewDealForm salesLeadId={lead.id} onClose={() => setAdding(false)} />
        </div>
      ) : null}
      {isError ? (
        <Callout tone="error">딜을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">딜이 없습니다.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 rounded-md border border-gray-200">
          {rows.map((deal) => (
            <DealItem
              key={deal.id}
              deal={deal}
              options={options}
              expanded={expandedId === deal.id}
              highlighted={openDealId === deal.id}
              onToggle={() => setExpandedId((current) => (current === deal.id ? null : deal.id))}
              onDeleted={onDealDeleted}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function DealItem({
  deal,
  options,
  expanded,
  highlighted,
  onToggle,
  onDeleted,
}: {
  deal: SalesDeal;
  options: SalesDealOptions;
  expanded: boolean;
  highlighted: boolean;
  onToggle: () => void;
  onDeleted?: (salesDealId: number) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  // 카드·행에서 이 딜을 골라 열었으면 모달 안에서 이 줄이 보이게 내린다. 처음 그릴 때 한 번이다.
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);

  return (
    <li
      ref={ref}
      data-deal-id={deal.id}
      className={cn(highlighted && 'bg-blue-50/50 ring-2 ring-blue-300 ring-inset')}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-gray-50"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold text-gray-900">{deal.name}</span>
          <span className="flex items-center gap-1.5 text-xs text-gray-500">
            <Badge tone="neutral">{stageName(options, deal.stageId)}</Badge>
            {deal.periodStartDate || deal.periodEndDate ? (
              <span>
                {deal.periodStartDate ?? ''} ~ {deal.periodEndDate ?? ''}
              </span>
            ) : null}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="text-sm text-gray-900">
            {deal.payment.amount == null ? '금액 없음' : `${formatCount(deal.payment.amount)}원`}
          </span>
          <span className={deal.payment.paid ? 'text-xs text-blue-600' : 'text-xs text-gray-400'}>
            {deal.payment.paid ? '결제 완료' : '결제 전'}
          </span>
        </span>
      </button>
      {expanded ? <DealProperties deal={deal} options={options} onDeleted={onDeleted} /> : null}
    </li>
  );
}

/** 펼친 딜의 칸들. 이름 · 값 줄이고 값 칸을 누르면 그 자리에서 고친다(딜 표와 같은 칸 편집기). */
function DealProperties({
  deal,
  options,
  onDeleted,
}: {
  deal: SalesDeal;
  options: SalesDealOptions;
  onDeleted?: (salesDealId: number) => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const remove = useDeleteSalesDeal();
  const { table, createOption } = useSalesDealTableEditor(setError);
  const { data: managerOptions } = useSalesManagerOptions();
  const { saveCell, createStage } = useDealCellSaver(options, setError);
  // 담당자가 선택지(관리자 100명까지)에 없어도 현재 값을 잃지 않게 한 칸을 더한다(리드 상세와 같다).
  const managers = (managerOptions ?? []).map((option) => ({
    id: option.value,
    name: option.label,
  }));
  const { manager } = deal;
  if (manager && !managers.some((option) => option.id === String(manager.userId))) {
    managers.push({ id: String(manager.userId), name: manager.name ?? `회원 ${manager.userId}` });
  }
  const columns = dealColumns(table.properties, options, managers).filter(
    (column) => !HIDDEN_KEYS.has(column.key),
  );

  return (
    <div className="border-t border-gray-100 px-1 pt-1 pb-2">
      {error ? (
        <Callout tone="error" className="mx-2 my-1">
          {serverErrorMessage(error) ??
            (error instanceof Error ? error.message : '저장하지 못했습니다.')}
        </Callout>
      ) : null}
      <dl className="flex flex-col">
        {columns.map((column) => (
          <div key={column.key} className="grid grid-cols-[8rem_minmax(0,1fr)] items-start">
            <dt className="truncate px-2 py-[7px] text-sm text-gray-500" title={column.name}>
              {column.name}
            </dt>
            <dd className="rounded">
              <PropertyCell
                column={column}
                value={column.value(deal)}
                display={dealCellDisplay(deal, column)}
                onSave={(value) => saveCell(deal, column, value)}
                onCreateOption={
                  column.builtIn
                    ? column.key === 'stage'
                      ? createStage
                      : undefined
                    : (name) => createOption(column.key, name)
                }
              />
            </dd>
          </div>
        ))}
        <DealContractRow deal={deal} />
      </dl>
      <div className="flex items-center justify-end gap-2 px-2 pt-1">
        {remove.isError ? (
          <span className="text-xs text-red-600">
            {serverErrorMessage(remove.error) ?? '딜을 지우지 못했습니다.'}
          </span>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => {
            if (
              !window.confirm(`딜 '${deal.name}' 을(를) 지울까요? 결제 기록도 함께 지워집니다.`)
            ) {
              return;
            }
            remove.mutate(deal.id, { onSuccess: () => onDeleted?.(deal.id) });
          }}
        >
          {remove.isPending ? '지우는 중' : '딜 지우기'}
        </Button>
      </div>
    </div>
  );
}
