import { useState, type ReactNode } from 'react';
import {
  MAX_SALES_DEALS_PER_DELETE,
  useDeleteSalesDeal,
  useDeleteSalesDeals,
} from '@/entities/sales-deal/api/useSalesDeals';
import type { SalesDeal, SalesDealOptions } from '@/entities/sales-deal/model/types';
import { DealStageEditor } from '@/entities/sales-deal/ui/DealStageEditor';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import { NewDealForm } from '@/features/sales-deal-create';
import { formatCount } from '@/shared/lib/format';
import { PropertyTable } from '@/widgets/property-table';
import { LEAD_KEY, TITLE_KEY, type DealColumn } from '../model/columns';
import { useDealCellSaver } from '../model/useDealCellSaver';
import { LeadLinkCell } from './LeadLinkCell';

/** 타입대로 그리는 모양 대신 그릴 것. 금액만 `1,200,000원` 으로 오른쪽에 붙인다. 리드 상세의 펼친 딜도 쓴다. */
export function dealCellDisplay(row: SalesDeal, column: DealColumn): ReactNode {
  if (column.key !== 'amount' || row.payment.amount == null) return undefined;
  return (
    <span className="block text-right [font-variant-numeric:tabular-nums]">
      {formatCount(row.payment.amount)}원
    </span>
  );
}

/**
 * 딜 표(노션식). 리드 표와 같은 범용 표(`widgets/property-table`)에 딜 칸을 얹는다(PRD `prd-sales-deal.md` 3장). 세일즈 보드의
 * `목록` 탭이 쓰고(PRD `prd-sales-deal-board.md` 4·10장), 리드 상세의 펼친 딜이 같은 칸·저장 규칙을 쓴다.
 *
 * - 칸 저장 규칙은 리드 상세의 펼친 딜과 같다(`useDealCellSaver`).
 * - 단계 선택지는 컬럼 메뉴에서 고치고, 선택 창에서 새 단계를 바로 만든다(`/sales-deals/options`).
 * - 딜 이름 칸의 `열기` 는 그 딜의 리드 상세를 띄우고 딜을 펼친다(`onOpenDeal`).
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
  onOpenDeal,
}: {
  rows: SalesDeal[];
  totalCount: number;
  columns: DealColumn[];
  options: SalesDealOptions;
  editor: TableDocumentEditor;
  error: unknown;
  onError: (error: unknown) => void;
  onOpenLead: (salesLeadId: number) => void;
  onOpenDeal: (deal: SalesDeal) => void;
}) {
  const { saveCell, replaceOptions, createStage, saving } = useDealCellSaver(options, onError);
  const remove = useDeleteSalesDeal();
  const removeMany = useDeleteSalesDeals();
  const [adding, setAdding] = useState(false);

  return (
    <PropertyTable
      rows={rows}
      totalCount={totalCount}
      columns={columns}
      editor={editor}
      titleKey={TITLE_KEY}
      defaultOrderHint="정렬이 없으면 매출 날짜(결제일, 없으면 기간 시작일)가 늦은 순이에요."
      saving={saving}
      error={error}
      onClearError={() => onError(null)}
      emptyText="조건에 맞는 딜이 없습니다."
      rowLabel={(row) => row.name}
      display={dealCellDisplay}
      renderCell={(row, column) =>
        column.key === LEAD_KEY ? (
          <LeadLinkCell row={row} onOpenLead={onOpenLead} onError={onError} />
        ) : undefined
      }
      onSaveCell={saveCell}
      onOpen={onOpenDeal}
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
