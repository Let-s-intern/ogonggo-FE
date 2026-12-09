import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { cn } from '@ogonggo/ui';
import {
  MAX_MANUAL_CONTRACTS_PER_DELETE,
  useDeleteManualContract,
  useDeleteManualContracts,
  useUpdateContractCustomFields,
  useUpdateManualContract,
} from '@/entities/sales-revenue/api/useRevenueContracts';
import {
  type ContractStatus,
  type ManualContractFields,
  type RevenueContract,
  isManualContract,
  revenueSourceName,
} from '@/entities/sales-revenue/model/revenueContract';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import type { CellValue } from '@/entities/sales-table/model/value';
import { formatCount } from '@/shared/lib/format';
import { PropertyTable } from '@/widgets/property-table';
import { LEAD_KEY, TITLE_KEY, type RevenueColumn } from '../model/columns';
import { LeadLinkCell } from './LeadLinkCell';

/**
 * 매출 표(계약 표, 노션식). 리드 표와 같은 범용 표(`widgets/property-table`)에 계약 칸을 얹는다.
 *
 * - 직접 추가 계약은 고정 칸을 모두 고친다(`PATCH /{id}/manual`, 그 칸만 보냄). 계약 이름·회사명은 비울 수 없고 상태는 계약
 *   상태 4개 중 하나다.
 * - 광고 신청 계약은 계약에서 온 칸이 읽기만 하는 회색 칸이다. 금액·상태는 계약 상세에서 고친다. 제목 칸의 `열기` 는 모든
 *   계약을 계약 상세로 연다.
 * - 리드 칸은 모든 계약에서 직접 고른다(`LeadLinkCell`). 사용자 칸은 `customFields` 합치기로 저장한다.
 * - 새 행은 직접 추가 계약이다(`+ 새로 만들기`). 지우기는 직접 추가 계약만 되고 광고 신청 계약은 빠진다.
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
  rows: RevenueContract[];
  totalCount: number;
  columns: RevenueColumn[];
  editor: TableDocumentEditor;
  error: unknown;
  onError: (error: unknown) => void;
  onOpenLead: (salesLeadId: number) => void;
}) {
  const navigate = useNavigate();
  const update = useUpdateManualContract();
  const updateCustom = useUpdateContractCustomFields();
  const remove = useDeleteManualContract();
  const removeMany = useDeleteManualContracts();
  const [adding, setAdding] = useState(false);
  const handlers = { onError: (cause: unknown) => onError(cause) };

  const saveCell = (row: RevenueContract, column: RevenueColumn, value: CellValue) => {
    onError(null);
    if (!column.builtIn) {
      updateCustom.mutate({ id: row.id, values: { [column.key]: value } }, handlers);
      return;
    }
    if (!isManualContract(row)) return;
    const save = (fields: ManualContractFields) => update.mutate({ id: row.id, fields }, handlers);
    switch (column.key) {
      case TITLE_KEY:
      case 'companyName':
        if (typeof value !== 'string' || !value.trim()) {
          onError(new Error(`${column.name}은 비울 수 없어요.`));
          return;
        }
        save({ [column.key]: value.trim() });
        return;
      case 'paymentAmount':
        save({ paymentAmount: typeof value === 'number' ? value : null });
        return;
      case 'status':
        // 상태는 늘 하나다. 선택 창의 `비우기` 는 받지 않는다.
        if (typeof value === 'string') save({ status: value as ContractStatus });
        return;
      case 'periodStartDate':
      case 'periodEndDate':
      case 'memo':
        save({ [column.key]: typeof value === 'string' ? value : null });
    }
  };

  const displayOf = (row: RevenueContract, column: RevenueColumn): ReactNode => {
    switch (column.key) {
      case 'source':
        return (
          <span
            className={cn(
              'rounded-[3px] px-1.5 text-[13px] leading-5',
              isManualContract(row) ? 'bg-gray-200/70 text-gray-800' : 'bg-blue-100 text-blue-800',
            )}
          >
            {revenueSourceName(row.source)}
          </span>
        );
      case 'paymentAmount':
        if (row.paymentAmount == null) {
          return row.status === 'APPROVED' ? (
            <span className="block text-right text-xs text-gray-400">결제 금액 없음</span>
          ) : null;
        }
        return (
          <span className="block text-right [font-variant-numeric:tabular-nums]">
            {formatCount(row.paymentAmount)}원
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
      defaultOrderHint="정렬이 없으면 매출 날짜가 늦은 순이에요."
      saving={update.isPending || updateCustom.isPending}
      error={error}
      onClearError={() => onError(null)}
      emptyText="조건에 맞는 계약이 없습니다."
      rowLabel={(row) => row.recruitmentTitle}
      display={displayOf}
      renderCell={(row, column) =>
        column.key === LEAD_KEY ? (
          <LeadLinkCell row={row} onOpenLead={onOpenLead} onError={onError} />
        ) : undefined
      }
      onSaveCell={saveCell}
      optionCreator={(column) =>
        column.builtIn ? undefined : (name) => editor.createOption(column.key, name)
      }
      onOpen={(row) => navigate(`/business/advertisement-contracts/${row.id}`)}
      deletion={{
        noun: '직접 추가 계약',
        max: MAX_MANUAL_CONTRACTS_PER_DELETE,
        keep: (row) => !isManualContract(row),
        keptNote: (count) =>
          `광고 신청 계약 ${count}건은 신청으로 들어온 계약이라 지우지 않고 빠져요.`,
        one: (row) => remove.mutateAsync(row.id),
        many: (picked) => removeMany.mutateAsync(picked.map((row) => row.id)),
      }}
      footer={(width) =>
        adding ? (
          <div style={{ width }} className="border-b border-gray-200 px-2 py-1">
            {/* 딜 만들기 폼으로 바꾸는 중(1.4). */}
            <button type="button" onClick={() => setAdding(false)}>
              닫기
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            style={{ width }}
            className="block h-[34px] border-b border-gray-200 px-2 text-left text-sm text-gray-400 hover:bg-gray-50"
          >
            + 새로 만들기(직접 추가 계약)
          </button>
        )
      }
    />
  );
}
