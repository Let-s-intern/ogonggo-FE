import { useState, type ReactNode } from 'react';
import { Button, Modal, cn } from '@ogonggo/ui';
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
import { ContractPicker, NewRevenueForm } from '@/features/sales-revenue-create';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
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
 * - 종류를 광고상품으로 바꾸면 광고 계약을 고르는 창이 뜬다. 광고상품에서 다른 종류로 바꾸면 서버가 계약을 떼고 결제 금액을
 *   행에 남긴다.
 * - 사용자 칸은 `customFields` 합치기로 저장하고, 선택 창에서 새 선택지를 바로 만든다.
 * - 회사 칸을 누르면 그 리드·고객사 상세가 뜬다.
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
  // 광고상품으로 바꾸려는 행. 계약을 골라야 바뀐다.
  const [toAdRow, setToAdRow] = useState<SalesRevenue | null>(null);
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
        if (typeof value !== 'string' || value === row.kind) return;
        if (value === AD_PRODUCT_KIND) setToAdRow(row);
        else save({ kind: value });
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
    <>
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
      {toAdRow ? <ToAdProductDialog row={toAdRow} onClose={() => setToAdRow(null)} /> : null}
    </>
  );
}

/**
 * 종류를 광고상품으로 바꾸는 창. 광고상품은 광고 계약 하나를 가리키고 금액을 그 계약에서 읽으므로 계약을 골라야 바뀐다. 지금
 * 적힌 금액은 계약의 결제 금액으로 바뀐다.
 */
function ToAdProductDialog({ row, onClose }: { row: SalesRevenue; onClose: () => void }) {
  const update = useUpdateSalesRevenue();
  const [contractId, setContractId] = useState('');
  return (
    <Modal
      open
      title="광고상품으로 바꾸기"
      description={`'${row.name}'에 붙일 광고 계약을 고르세요. 금액은 계약의 결제 금액을 읽어요.`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ContractPicker value={contractId} onChange={setContractId} exceptRevenueId={row.id} />
        </div>
        {row.amount != null ? (
          <p className="text-xs text-gray-500">
            지금 적힌 금액 {formatCount(row.amount)}원은 계약의 결제 금액으로 바뀌어요.
          </p>
        ) : null}
        {update.isError ? (
          <p className="text-xs text-red-600">
            {serverErrorMessage(update.error) ?? '종류를 바꾸지 못했습니다.'}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            취소
          </Button>
          <Button
            size="sm"
            disabled={!contractId || update.isPending}
            onClick={() =>
              update.mutate(
                {
                  id: row.id,
                  fields: { kind: AD_PRODUCT_KIND, advertisementContractId: Number(contractId) },
                },
                { onSuccess: onClose },
              )
            }
          >
            {update.isPending ? '바꾸는 중' : '바꾸기'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
