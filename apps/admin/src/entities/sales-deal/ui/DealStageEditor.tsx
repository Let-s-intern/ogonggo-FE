import { useState } from 'react';
import type { SalesDealOptions, SalesDealStageOption } from '@/entities/sales-deal/model/types';
import { newId } from '@/entities/sales-table/model/types';

const INPUT =
  'h-7 min-w-0 flex-1 rounded border border-gray-200 px-2 text-[13px] outline-none focus:border-blue-500';

/**
 * 새 단계. `excludeFromUnpaid` 는 서버가 받는 칸이라 거짓으로 채운다. 미결제가 계약 기준으로 바뀌어(LC-3740) 화면은 이 값을
 * 쓰지 않는다.
 */
export const newDealStage = (name: string): SalesDealStageOption => ({
  id: newId('s'),
  name,
  excludeFromUnpaid: false,
});

/**
 * 딜 단계 선택지 편집(노션 선택 속성처럼). 딜 표의 단계 컬럼 메뉴와 회원·리드·고객사 페이지 옵션 설정의 `딜 단계` 탭이 쓴다. 이름을
 * 바꾸고(칸을 벗어나면 저장), 더하고(Enter), 지운다. 쓰는 딜이 있는 단계를 지우면 서버가 거절하고 부르는 쪽이 이유를 보인다.
 * 예전의 `미결제에서 뺌` 은 미결제가 계약 기준으로 바뀌어 쓸 곳이 없어 뺐다(PRD `prd-sales-deal-contract-split.md` 1.4).
 *
 * `reorderable` 이면 줄마다 `위로`·`아래로` 가 있다. 목록 순서가 칸반의 칸 순서다(PRD `prd-sales-deal-board.md`). 컬럼 메뉴는
 * 좁아 순서 바꾸기를 두지 않는다.
 */
export function DealStageEditor({
  options,
  onSave,
  reorderable = false,
}: {
  options: SalesDealOptions;
  onSave: (options: SalesDealOptions) => void;
  reorderable?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const list = options.stages;
  const replace = (stages: SalesDealStageOption[]) => onSave({ ...options, stages });
  const add = () => {
    const name = draft.trim();
    if (!name || list.some((option) => option.name === name)) return;
    replace([...list, newDealStage(name)]);
    setDraft('');
  };
  const move = (index: number, direction: -1 | 1) => {
    const next = [...list];
    const current = next[index];
    const neighbour = next[index + direction];
    if (!current || !neighbour) return;
    next[index] = neighbour;
    next[index + direction] = current;
    replace(next);
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">선택지</span>
      {list.map((option, index) => (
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
          {reorderable ? (
            <>
              <button
                type="button"
                aria-label={`${option.name} 위로`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className="rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100 disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                위로
              </button>
              <button
                type="button"
                aria-label={`${option.name} 아래로`}
                disabled={index === list.length - 1}
                onClick={() => move(index, 1)}
                className="rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100 disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                아래로
              </button>
            </>
          ) : null}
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
      <p className="text-[11px] leading-4 text-gray-400">쓰는 딜이 있는 단계는 지울 수 없어요.</p>
    </div>
  );
}
