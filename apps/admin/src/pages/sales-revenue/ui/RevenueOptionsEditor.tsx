import { useState } from 'react';
import { Select } from '@ogonggo/ui';
import {
  AD_PRODUCT_KIND,
  STATUS_GROUP_OPTIONS,
  type SalesRevenueOptions,
  type SalesRevenueStatusGroup,
} from '@/entities/sales-revenue/model/types';
import { newId } from '@/entities/sales-table/model/types';

const INPUT =
  'h-7 min-w-0 flex-1 rounded border border-gray-200 px-2 text-[13px] outline-none focus:border-blue-500';

/** 새 선택지. 상태는 매출로 세지 않는 `진행 중` 으로 시작한다 — 묶음은 옆에서 바로 바꾼다. */
export const newRevenueOption = (field: keyof SalesRevenueOptions, name: string) =>
  field === 'statuses'
    ? { id: newId('s'), name, group: 'PENDING' as const }
    : { id: newId('k'), name };

/**
 * 종류·상태 컬럼 메뉴의 선택지 편집. 이름을 바꾸고(칸을 벗어나면 저장), 더하고(Enter), 지운다. 상태는 선택지마다 묶음(매출로
 * 셈, 진행 중, 세지 않음)을 고른다 — 대시보드 합계가 이 묶음을 따른다. 광고상품 종류는 광고 계약에 붙는 고정 선택지라 지우지
 * 못한다. 쓰는 기록이 있는 선택지를 지우면 서버가 거절하고 표 위에 이유가 뜬다.
 */
export function RevenueOptionsEditor({
  field,
  options,
  onSave,
}: {
  field: keyof SalesRevenueOptions;
  options: SalesRevenueOptions;
  onSave: (options: SalesRevenueOptions) => void;
}) {
  const [draft, setDraft] = useState('');
  const list: { id: string; name: string; group?: SalesRevenueStatusGroup }[] = options[field];
  const replace = (items: typeof list) => onSave({ ...options, [field]: items });
  const add = () => {
    const name = draft.trim();
    if (!name || list.some((option) => option.name === name)) return;
    replace([...list, newRevenueOption(field, name)]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">선택지</span>
      {list.map((option) => (
        <div key={`${option.id}:${option.name}`} className="flex items-center gap-1">
          <input
            aria-label="선택지 이름"
            defaultValue={option.name}
            maxLength={30}
            onBlur={(event) => {
              const name = event.target.value.trim();
              if (name && name !== option.name) {
                replace(list.map((item) => (item.id === option.id ? { ...item, name } : item)));
              } else {
                event.target.value = option.name;
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.currentTarget.blur();
              }
            }}
            className={INPUT}
          />
          {option.group ? (
            <Select
              aria-label={`${option.name} 묶음`}
              options={STATUS_GROUP_OPTIONS}
              value={option.group}
              onChange={(event) =>
                replace(
                  list.map((item) =>
                    item.id === option.id
                      ? { ...item, group: event.target.value as SalesRevenueStatusGroup }
                      : item,
                  ),
                )
              }
              className="h-7 w-24 px-1.5 text-xs"
            />
          ) : null}
          {option.id === AD_PRODUCT_KIND ? (
            <span className="px-1.5 text-xs text-gray-400">고정</span>
          ) : (
            <button
              type="button"
              onClick={() => replace(list.filter((item) => item.id !== option.id))}
              className="rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100"
            >
              삭제
            </button>
          )}
        </div>
      ))}
      <input
        aria-label="새 선택지"
        value={draft}
        maxLength={30}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            add();
          }
        }}
        placeholder="+ 선택지 추가 (Enter)"
        className="h-7 rounded border border-dashed border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500"
      />
      <p className="text-[11px] leading-4 text-gray-400">
        {field === 'statuses'
          ? '매출로 셈은 매출 합계에, 진행 중은 진행 중 금액에 들어가요. 쓰는 기록이 있는 선택지는 지울 수 없어요.'
          : '광고상품은 광고 계약의 결제 금액을 읽는 고정 종류예요. 광고상품 말고 추가한 종류는 광고 계약을 붙이지 않고 금액을 직접 적어요. 광고상품에서 다른 종류로 바꾸면 계약을 떼고 그 금액을 행에 남겨요.'}
      </p>
    </div>
  );
}
