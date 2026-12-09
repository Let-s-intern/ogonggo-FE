import { useState } from 'react';
import type { SalesDealOptions, SalesDealStatusOption } from '@/entities/sales-deal/model/types';
import { newId } from '@/entities/sales-table/model/types';

const INPUT =
  'h-7 min-w-0 flex-1 rounded border border-gray-200 px-2 text-[13px] outline-none focus:border-blue-500';

/** 새 상태. 미결제 금액에 드는 상태로 시작한다 — 뺌 여부는 옆에서 바로 바꾼다. */
export const newDealStatus = (name: string): SalesDealStatusOption => ({
  id: newId('s'),
  name,
  excludeFromUnpaid: false,
});

/**
 * 상태 컬럼 메뉴의 선택지 편집(노션 선택 속성처럼). 이름을 바꾸고(칸을 벗어나면 저장), 더하고(Enter), 지운다. 상태마다 `미결제에서
 * 뺌` 을 고른다 — 대시보드의 미결제 금액이 이것을 따른다(PRD `prd-sales-deal.md` 2장). 쓰는 딜이 있는 상태를 지우면 서버가
 * 거절하고 표 위에 이유가 뜬다.
 */
export function DealStatusEditor({
  options,
  onSave,
}: {
  options: SalesDealOptions;
  onSave: (options: SalesDealOptions) => void;
}) {
  const [draft, setDraft] = useState('');
  const list = options.statuses;
  const replace = (statuses: SalesDealStatusOption[]) => onSave({ ...options, statuses });
  const add = () => {
    const name = draft.trim();
    if (!name || list.some((option) => option.name === name)) return;
    replace([...list, newDealStatus(name)]);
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
          <label className="flex shrink-0 items-center gap-1 px-1 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={option.excludeFromUnpaid}
              onChange={(event) =>
                replace(
                  list.map((item) =>
                    item.id === option.id
                      ? { ...item, excludeFromUnpaid: event.target.checked }
                      : item,
                  ),
                )
              }
            />
            미결제에서 뺌
          </label>
          <button
            type="button"
            onClick={() => replace(list.filter((item) => item.id !== option.id))}
            className="rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100"
          >
            삭제
          </button>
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
        미결제에서 뺌을 고른 상태의 딜은 결제 완료가 아니어도 미결제 금액에 들지 않아요. 매출은
        상태와 상관없이 결제 완료만 세요. 쓰는 딜이 있는 상태는 지울 수 없어요.
      </p>
    </div>
  );
}
