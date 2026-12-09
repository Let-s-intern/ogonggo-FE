import { useState, type ReactNode } from 'react';
import { cn } from '@ogonggo/ui';
import {
  MAX_SALES_REVENUES_PER_DELETE,
  useDeleteSalesRevenue,
  useDeleteSalesRevenues,
  useUpdateSalesRevenue,
  useUpdateSalesRevenueCustomFields,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import {
  type SalesRevenue,
  type SalesRevenueFields,
  type SalesRevenueStatus,
  salesRevenueKindLabel,
} from '@/entities/sales-revenue/model/types';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import type { CellValue } from '@/entities/sales-table/model/value';
import { NewRevenueForm } from '@/features/sales-revenue-create';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { PropertyTable } from '@/widgets/property-table';
import { LEAD_KEY, TITLE_KEY, type RevenueColumn } from '../model/columns';

/**
 * 매출 기록 표(노션식). 리드 표와 같은 범용 표(`widgets/property-table`)에 매출 칸을 얹는다.
 *
 * - 고정 칸 저장은 매출 기록 PATCH 로 그 칸만 보낸다. 이름은 비울 수 없고 상태는 비우지 않는다.
 * - 사용자 칸은 `customFields` 합치기로 저장하고, 선택 창에서 새 선택지를 바로 만든다.
 * - 연결 행 칸을 누르면 그 리드·고객사 상세가 뜬다.
 */
export function RevenueTable({
  rows,
  totalCount,
  columns,
  editor,
  error,
  onError,
  onOpenLead,
}: {
  rows: SalesRevenue[];
  totalCount: number;
  columns: RevenueColumn[];
  editor: TableDocumentEditor;
  error: unknown;
  onError: (error: unknown) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const update = useUpdateSalesRevenue();
  const updateCustom = useUpdateSalesRevenueCustomFields();
  const remove = useDeleteSalesRevenue();
  const removeMany = useDeleteSalesRevenues();
  const [adding, setAdding] = useState(false);
  const handlers = { onError: (cause: unknown) => onError(cause) };

  const saveCell = (row: SalesRevenue, column: RevenueColumn, value: CellValue) => {
    onError(null);
    if (!column.builtIn) {
      updateCustom.mutate({ id: row.id, values: { [column.key]: value } }, handlers);
      return;
    }
    const save = (fields: SalesRevenueFields) => update.mutate({ id: row.id, fields }, handlers);
    switch (column.key) {
      case TITLE_KEY:
        if (typeof value !== 'string' || !value) {
          onError(new Error('이름은 비울 수 없어요.'));
          return;
        }
        save({ name: value });
        return;
      case 'amount':
        save({ amount: typeof value === 'number' ? value : null });
        return;
      case 'status':
        // 상태는 늘 하나다. 선택 창의 `비우기` 는 받지 않는다.
        if (typeof value === 'string') save({ status: value as SalesRevenueStatus });
        return;
      case 'periodStartDate':
      case 'periodEndDate':
      case 'memo':
        save({ [column.key]: typeof value === 'string' ? value : null });
    }
  };

  const displayOf = (row: SalesRevenue, column: RevenueColumn): ReactNode => {
    switch (column.key) {
      case 'kind':
        return (
          <span className="flex flex-col gap-0.5">
            <span>
              <span
                className={cn(
                  'rounded-[3px] px-1.5 text-[13px] leading-5',
                  row.kind === 'AD_PRODUCT'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-gray-200/70 text-gray-800',
                )}
              >
                {salesRevenueKindLabel(row.kind)}
              </span>
            </span>
            {row.advertisementContract ? (
              <span className="text-xs text-gray-400">
                <ClampText text={row.advertisementContract.recruitmentTitle} />
              </span>
            ) : null}
          </span>
        );
      case 'amount':
        if (row.amount == null) {
          return row.kind === 'AD_PRODUCT' ? (
            <span className="block text-right text-xs text-gray-400">결제 금액 없음</span>
          ) : null;
        }
        return (
          <span className="block text-right [font-variant-numeric:tabular-nums]">
            {formatCount(row.amount)}원
          </span>
        );
      default:
        return undefined;
    }
  };

  return (
    <PropertyTable
      rows={rows}
      totalCount={totalCount}
      columns={columns}
      editor={editor}
      titleKey={TITLE_KEY}
      defaultOrderHint="정렬이 없으면 기간 시작일이 늦은 순이에요."
      saving={update.isPending || updateCustom.isPending}
      error={error}
      onClearError={() => onError(null)}
      emptyText="조건에 맞는 매출 기록이 없습니다."
      rowLabel={(row) => row.name}
      display={displayOf}
      renderCell={(row, column) =>
        column.key === LEAD_KEY ? (
          <button
            type="button"
            title="눌러서 리드·고객사 상세 열기"
            onClick={() => onOpenLead(row.salesLeadId)}
            className="block min-h-[34px] w-full px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
          >
            <span className="line-clamp-2 break-words">
              {row.salesLead.companyName}
              {row.salesLead.name ? (
                <span className="text-gray-500"> {row.salesLead.name}</span>
              ) : null}
            </span>
          </button>
        ) : undefined
      }
      onSaveCell={saveCell}
      optionCreator={(column) =>
        column.builtIn ? undefined : (name) => editor.createOption(column.key, name)
      }
      deletion={{
        noun: '매출 기록',
        max: MAX_SALES_REVENUES_PER_DELETE,
        one: (row) => remove.mutateAsync(row.id),
        many: (picked) => removeMany.mutateAsync(picked.map((row) => row.id)),
      }}
      footer={(width) =>
        adding ? (
          <div style={{ width }} className="border-b border-gray-200 px-2 py-1">
            <NewRevenueForm onClose={() => setAdding(false)} />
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
