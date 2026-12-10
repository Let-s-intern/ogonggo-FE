import {
  useSaveSalesDealOptions,
  useUpdateSalesDeal,
  useUpdateSalesDealCustomFields,
} from '@/entities/sales-deal/api/useSalesDeals';
import type {
  SalesDeal,
  SalesDealFields,
  SalesDealOptions,
} from '@/entities/sales-deal/model/types';
import { newDealStage } from '@/entities/sales-deal/ui/DealStageEditor';
import type { CellValue } from '@/entities/sales-table/model/value';
import { TITLE_KEY, type DealColumn } from './columns';

/**
 * 딜 칸 하나 저장. 딜 표(`DealTable`)와 리드 상세의 펼친 딜(`widgets/sales-lead-detail` 의 `DealSection`)이 같은 규칙으로 고친다.
 *
 * - 고정 칸은 딜 PATCH 로 그 칸만 보낸다. 결제 금액·결제 완료·결제일은 `payment` 의 그 칸만 보낸다. 딜 이름은 비울 수 없고
 *   단계는 비우지 않는다.
 * - 사용자 칸은 `customFields` 합치기로 저장한다.
 * - 단계 선택 창의 `만들기` 는 단계 선택지 목록 끝에 새 단계를 더해 저장하고 고른다(`createStage`).
 *
 * 저장할 때마다 `onError(null)` 로 앞 오류를 지우고, 실패하면 `onError` 로 알린다.
 */
export function useDealCellSaver(options: SalesDealOptions, onError: (error: unknown) => void) {
  const update = useUpdateSalesDeal();
  const updateCustom = useUpdateSalesDealCustomFields();
  const saveOptions = useSaveSalesDealOptions();
  const handlers = { onError: (cause: unknown) => onError(cause) };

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

  /** 단계 선택지 목록 전체 저장(컬럼 메뉴의 편집기). */
  const replaceOptions = (next: SalesDealOptions) => {
    onError(null);
    saveOptions.mutate(next, handlers);
  };

  /** 선택 창에서 새 단계를 만들어 고른다. */
  const createStage = async (name: string) => {
    const option = newDealStage(name);
    await saveOptions.mutateAsync({ ...options, stages: [...options.stages, option] });
    return { id: option.id, name: option.name };
  };

  return {
    saveCell,
    replaceOptions,
    createStage,
    saving: update.isPending || updateCustom.isPending || saveOptions.isPending,
  };
}
