import { useState, type ReactNode } from 'react';
import {
  MAX_SALES_DEALS_PER_DELETE,
  useDeleteSalesDeal,
  useDeleteSalesDeals,
  useSaveSalesDealOptions,
  useUpdateSalesDeal,
  useUpdateSalesDealCustomFields,
} from '@/entities/sales-deal/api/useSalesDeals';
import type {
  SalesDeal,
  SalesDealFields,
  SalesDealOptions,
} from '@/entities/sales-deal/model/types';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import type { CellValue } from '@/entities/sales-table/model/value';
import { NewDealForm } from '@/features/sales-deal-create';
import { formatCount } from '@/shared/lib/format';
import { PropertyTable } from '@/widgets/property-table';
import { LEAD_KEY, TITLE_KEY, type DealColumn } from '../model/columns';
import { DealStageEditor, newDealStage } from '@/entities/sales-deal/ui/DealStageEditor';
import { LeadLinkCell } from './LeadLinkCell';

/**
 * 딜 표(노션식). 리드 표와 같은 범용 표(`widgets/property-table`)에 딜 칸을 얹는다(PRD `prd-sales-deal.md` 3장).
 *
 * - 고정 칸 저장은 딜 PATCH 로 그 칸만 보낸다. 결제 금액·결제 완료·결제일은 `payment` 의 그 칸만 보낸다. 딜 이름은 비울 수 없고
 *   단계는 비우지 않는다.
 * - 단계 선택지는 컬럼 메뉴에서 고치고, 선택 창에서 새 단계를 바로 만든다(`/sales-deals/options`).
 * - 리드 칸은 누르면 그 리드·고객사 상세가 뜨고 `바꾸기` 로 다른 행을 고른다(`LeadLinkCell`). 딜은 리드 없이 두지 않는다.
 * - 사용자 칸은 `customFields` 합치기로 저장하고, 선택 창에서 새 선택지를 바로 만든다.
 * - 새 행은 `+ 새로 만들기` 의 작은 폼에서 리드를 먼저 고르고 만든다(`NewDealForm`).
 */
export function DealTable({
  rows,
  totalCount,
  columns,
  options,
  editor,
  error,
  onError,
  onOpenLead,
}: {
  rows: SalesDeal[];
  totalCount: number;
  columns: DealColumn[];
  options: SalesDealOptions;
  editor: TableDocumentEditor;
  error: unknown;
  onError: (error: unknown) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const update = useUpdateSalesDeal();
  const updateCustom = useUpdateSalesDealCustomFields();
  const remove = useDeleteSalesDeal();
  const removeMany = useDeleteSalesDeals();
  const saveOptions = useSaveSalesDealOptions();
  const [adding, setAdding] = useState(false);
  const handlers = { onError: (cause: unknown) => onError(cause) };

  const replaceOptions = (next: SalesDealOptions) => {
    onError(null);
    saveOptions.mutate(next, handlers);
  };
  const createStage = async (name: string) => {
    const option = newDealStage(name);
    await saveOptions.mutateAsync({ ...options, stages: [...options.stages, option] });
    return { id: option.id, name: option.name };
  };

  const saveCell = (row: SalesDeal, column: DealColumn, value: CellValue) => {
    onError(null);
    if (!column.builtIn) {
      updateCustom.mutate({ id: row.id, values: { [column.key]: value } }, handlers);
      return;
    }
    const save = (fields: SalesDealFields) => update.mutate({ id: row.id, fields }, handlers);
    const text = typeof value === 'string' ? value : null;
    switch (column.key) {
      case TITLE_KEY:
        if (!text?.trim()) {
          onError(new Error('딜 이름은 비울 수 없어요.'));
          return;
        }
        save({ name: text.trim() });
        return;
      case 'stage':
        // 단계는 늘 하나다. 선택 창의 `비우기` 는 받지 않는다.
        if (text) save({ stageId: text });
        return;
      case 'manager':
        save({ managerUserId: text ? Number(text) : null });
        return;
      case 'amount':
        save({ payment: { amount: typeof value === 'number' ? value : null } });
        return;
      case 'paid':
        save({ payment: { paid: value === true } });
        return;
      case 'paidDate':
        save({ payment: { paidDate: text } });
        return;
      case 'periodStartDate':
      case 'periodEndDate':
      case 'memo':
        save({ [column.key]: text });
    }
  };

  const displayOf = (row: SalesDeal, column: DealColumn): ReactNode => {
    if (column.key !== 'amount' || row.payment.amount == null) return undefined;
    return (
      <span className="block text-right [font-variant-numeric:tabular-nums]">
        {formatCount(row.payment.amount)}원
      </span>
    );
  };

  return (
    <PropertyTable
      rows={rows}
      totalCount={totalCount}
      columns={columns}
      editor={editor}
      titleKey={TITLE_KEY}
      defaultOrderHint="정렬이 없으면 매출 날짜(결제일, 없으면 기간 시작일)가 늦은 순이에요."
      saving={update.isPending || updateCustom.isPending || saveOptions.isPending}
      error={error}
      onClearError={() => onError(null)}
      emptyText="조건에 맞는 딜이 없습니다."
      rowLabel={(row) => row.name}
      display={displayOf}
      renderCell={(row, column) =>
        column.key === LEAD_KEY ? (
          <LeadLinkCell row={row} onOpenLead={onOpenLead} onError={onError} />
        ) : undefined
      }
      onSaveCell={saveCell}
      optionCreator={(column) => {
        if (!column.builtIn) return (name) => editor.createOption(column.key, name);
        return column.key === 'stage' ? createStage : undefined;
      }}
      columnSettings={(column) =>
        column.key === 'stage' ? (
          <DealStageEditor options={options} onSave={replaceOptions} />
        ) : undefined
      }
      deletion={{
        noun: '딜',
        max: MAX_SALES_DEALS_PER_DELETE,
        one: (row) => remove.mutateAsync(row.id),
        many: (picked) => removeMany.mutateAsync(picked.map((row) => row.id)),
      }}
      footer={(width) =>
        adding ? (
          <div style={{ width }} className="border-b border-gray-200 px-2 py-1">
            <NewDealForm onClose={() => setAdding(false)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            style={{ width }}
            className="block h-[34px] border-b border-gray-200 px-2 text-left text-sm text-gray-400 hover:bg-gray-50"
          >
            + 새로 만들기
          </button>
        )
      }
    />
  );
}
