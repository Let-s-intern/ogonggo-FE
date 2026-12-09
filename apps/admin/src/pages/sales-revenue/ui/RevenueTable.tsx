import { useState, type ReactNode } from 'react';
import { Button, Modal, Select, cn } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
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
  // 회사가 비어 있는 자동 매출(승인 계약)을 붙일 리드·고객사를 고르는 창.
  const [linkRow, setLinkRow] = useState<SalesRevenue | null>(null);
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
          column.key === LEAD_KEY && row.salesLeadId === null ? (
            <button
              type="button"
              title="눌러서 이 매출을 붙일 리드·고객사 고르기"
              onClick={() => setLinkRow(row)}
              className="flex min-h-[34px] w-full items-center gap-1.5 px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
            >
              <span className="truncate text-gray-500">
                {row.advertisementContract?.companyName ?? '회사 없음'}
              </span>
              <span className="shrink-0 rounded border border-blue-200 px-1.5 text-xs text-blue-700">
                회사 연결
              </span>
            </button>
          ) : column.key === LEAD_KEY ? (
            <button
              type="button"
              title="눌러서 리드·고객사 상세 열기"
              onClick={() => row.salesLeadId !== null && onOpenLead(row.salesLeadId)}
              className="block min-h-[34px] w-full px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
            >
              <span className="line-clamp-2 break-words">
                {row.salesLead?.companyName}
                {row.salesLead?.name ? (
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
      {linkRow ? <LinkLeadDialog row={linkRow} onClose={() => setLinkRow(null)} /> : null}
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

/**
 * 회사가 비어 있는 자동 매출(승인 계약)을 리드·고객사 행에 붙인다. 찾는 칸은 계약의 회사명으로 채워 두고, 고르면
 * `salesLeadId` 를 고친다. 붙은 뒤에는 그 행의 상세·세일즈 보드 매출 칸에 이 매출이 함께 잡힌다.
 */
function LinkLeadDialog({ row, onClose }: { row: SalesRevenue; onClose: () => void }) {
  const update = useUpdateSalesRevenue();
  const [keyword, setKeyword] = useState(row.advertisementContract?.companyName ?? '');
  const [leadId, setLeadId] = useState('');
  const leads = useSalesLeadSearch(keyword);
  return (
    <Modal
      open
      title="회사 연결"
      description={`'${row.name}' 매출을 붙일 리드·고객사를 고르세요. 같은 회사명의 행이 없거나 여럿이라 자동으로 붙이지 못했어요.`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="리드·고객사 찾기"
            placeholder="회사명·이름으로 찾기"
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value);
              setLeadId('');
            }}
            className="h-[30px] w-40 rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500"
          />
          <Select
            aria-label="붙일 리드·고객사"
            options={[
              {
                value: '',
                label: keyword.trim()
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
            className={cn('h-[30px] px-2 text-sm', 'w-56')}
          />
        </div>
        {update.isError ? (
          <p className="text-xs text-red-600">
            {serverErrorMessage(update.error) ?? '회사를 연결하지 못했습니다.'}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            취소
          </Button>
          <Button
            size="sm"
            disabled={!leadId || update.isPending}
            onClick={() =>
              update.mutate(
                { id: row.id, fields: { salesLeadId: Number(leadId) } },
                { onSuccess: onClose },
              )
            }
          >
            {update.isPending ? '연결하는 중' : '연결'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
