import { useState, type ReactNode } from 'react';
import { cn } from '@ogonggo/ui';
import {
  MAX_SALES_REVENUES_PER_DELETE,
  useDeleteSalesRevenue,
  useDeleteSalesRevenues,
  useSaveSalesRevenueOptions,
  useUpdateSalesRevenue,
  useUpdateSalesRevenueCustomFields,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import {
  AD_PRODUCT_KIND,
  type SalesRevenue,
  type SalesRevenueFields,
  type SalesRevenueOptions,
  optionName,
} from '@/entities/sales-revenue/model/types';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import type { CellValue } from '@/entities/sales-table/model/value';
import { PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { NewRevenueForm } from '@/features/sales-revenue-create';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { PropertyTable } from '@/widgets/property-table';
import { LEAD_KEY, TITLE_KEY, type RevenueColumn } from '../model/columns';
import { RevenueOptionsEditor, newRevenueOption } from './RevenueOptionsEditor';

/** 선택지를 운영자가 고치는 기본 컬럼과 그 선택지 목록. */
const OPTION_FIELDS: Record<string, keyof SalesRevenueOptions> = {
  kind: 'kinds',
  status: 'statuses',
};

/**
 * 매출 기록 표(노션식). 리드 표와 같은 범용 표(`widgets/property-table`)에 매출 칸을 얹는다.
 *
 * - 고정 칸 저장은 매출 기록 PATCH 로 그 칸만 보낸다. 이름은 비울 수 없고 종류·상태는 비우지 않는다.
 * - 종류·상태의 선택지는 컬럼 메뉴에서 고치고, 선택 창에서 새 선택지를 바로 만든다(`/sales-revenues/options`).
 * - 광고상품 행은 승인된 광고 계약에서 서버가 만든다(2026-12-09 사용자). 종류·금액·상태·기간은 읽기만 하고, 지우기에서 빠진다.
 *   기타 행의 종류 선택 창에는 광고상품이 없다. 새 행도 광고상품이 아닌 종류로만 만든다.
 * - 사용자 칸은 `customFields` 합치기로 저장하고, 선택 창에서 새 선택지를 바로 만든다.
 * - 회사 칸을 누르면 그 리드·고객사 상세가 뜬다. 붙은 행이 없는 광고상품(계약 회원을 연결한 행이 없음)은 계약의 회사명만
 *   보이고 누를 수 없다.
 */
export function RevenueTable({
  rows,
  totalCount,
  columns,
  options,
  editor,
  error,
  onError,
  onOpenLead,
}: {
  rows: SalesRevenue[];
  totalCount: number;
  columns: RevenueColumn[];
  options: SalesRevenueOptions;
  editor: TableDocumentEditor;
  error: unknown;
  onError: (error: unknown) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const update = useUpdateSalesRevenue();
  const updateCustom = useUpdateSalesRevenueCustomFields();
  const remove = useDeleteSalesRevenue();
  const removeMany = useDeleteSalesRevenues();
  const saveOptions = useSaveSalesRevenueOptions();
  const [adding, setAdding] = useState(false);
  const handlers = { onError: (cause: unknown) => onError(cause) };

  const replaceOptions = (next: SalesRevenueOptions) => {
    onError(null);
    saveOptions.mutate(next, handlers);
  };
  const createOption = async (field: keyof SalesRevenueOptions, name: string) => {
    const option = newRevenueOption(field, name);
    await saveOptions.mutateAsync({ ...options, [field]: [...options[field], option] });
    return { id: option.id, name: option.name };
  };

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
        if (typeof value === 'string') save({ status: value });
        return;
      case 'kind':
        // 광고상품으로는 바꾸지 않는다(선택 창에도 없다).
        if (typeof value === 'string' && value !== row.kind && value !== AD_PRODUCT_KIND) {
          save({ kind: value });
        }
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
                  row.kind === AD_PRODUCT_KIND
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-gray-200/70 text-gray-800',
                )}
              >
                {optionName(options.kinds, row.kind)}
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
          return row.kind === AD_PRODUCT_KIND ? (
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
      saving={update.isPending || updateCustom.isPending || saveOptions.isPending}
      error={error}
      onClearError={() => onError(null)}
      emptyText="조건에 맞는 매출 기록이 없습니다."
      rowLabel={(row) => row.name}
      display={displayOf}
      renderCell={(row, column) => {
        if (column.key === 'kind' && row.kind !== AD_PRODUCT_KIND) {
          // 기타 행의 종류 선택 창에서는 광고상품을 뺀다. 필터·광고상품 행이 쓰도록 컬럼의 선택지는 그대로 둔다.
          return (
            <PropertyCell
              column={{
                ...column,
                options: column.options?.filter((option) => option.id !== AD_PRODUCT_KIND),
              }}
              value={column.value(row)}
              display={displayOf(row, column)}
              onSave={(value) => saveCell(row, column, value)}
              onCreateOption={(name) => createOption('kinds', name)}
            />
          );
        }
        if (column.key !== LEAD_KEY) return undefined;
        const { salesLead, salesLeadId } = row;
        if (salesLeadId === null || !salesLead) {
          return (
            <span
              title="계약 회원을 연결한 리드·고객사가 없어 계약의 회사명을 보여요"
              className="block min-h-[34px] px-2 py-[7px] text-sm text-gray-500"
            >
              <span className="line-clamp-2 break-words">
                {row.advertisementContract?.companyName ?? ''}
              </span>
            </span>
          );
        }
        return (
          <button
            type="button"
            title="눌러서 리드·고객사 상세 열기"
            onClick={() => onOpenLead(salesLeadId)}
            className="block min-h-[34px] w-full px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
          >
            <span className="line-clamp-2 break-words">
              {salesLead.companyName}
              {salesLead.name ? <span className="text-gray-500"> {salesLead.name}</span> : null}
            </span>
          </button>
        );
      }}
      onSaveCell={saveCell}
      optionCreator={(column) => {
        if (!column.builtIn) return (name) => editor.createOption(column.key, name);
        const field = OPTION_FIELDS[column.key];
        return field ? (name) => createOption(field, name) : undefined;
      }}
      columnSettings={(column) => {
        const field = OPTION_FIELDS[column.key];
        return field ? (
          <RevenueOptionsEditor field={field} options={options} onSave={replaceOptions} />
        ) : undefined;
      }}
      deletion={{
        noun: '매출 기록',
        max: MAX_SALES_REVENUES_PER_DELETE,
        keep: (row) => row.kind === AD_PRODUCT_KIND,
        keptNote: (count) =>
          `광고상품 ${count}건은 승인된 광고 계약에서 생기는 기록이라 지우지 않고 빠져요.`,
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
