import { useState } from 'react';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { useSalesOptions } from '../api/useSalesOptions';
import {
  useCreateSalesOption,
  useDeleteSalesOption,
  useRenameSalesOption,
  useReorderSalesOptions,
} from '../api/useSalesOptionMutations';

const INPUT =
  'h-7 min-w-0 flex-1 rounded border border-gray-200 px-2 text-[13px] outline-none focus:border-blue-500';
const SMALL_BUTTON =
  'rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100 disabled:text-gray-300 disabled:hover:bg-transparent';

/**
 * 리드 영업 단계(세일즈 옵션 `STAGE`) 선택지 편집. 리드·고객사 표의 단계 컬럼 메뉴가 쓴다(2026-12-17 사용자). 딜 표의 딜 단계
 * 편집기(`entities/sales-deal/ui/DealStageEditor`)와 같은 모양으로 이름을 바꾸고(칸을 벗어나면 저장), 더하고(Enter), 순서를
 * 바꾸고, 지운다. 목록 순서가 리드 칸반의 칸 순서다.
 *
 * 딜 단계는 목록을 통째로 저장하지만 영업 단계는 세일즈 옵션 API 라 동작마다 바로 보낸다(옵션 설정 창의 종류 탭과 같다). 순서
 * 변경 API 가 그 종류의 id 전부를 받아서, 변경이 끝나 목록을 다시 읽기 전에는 옮기기를 막는다.
 *
 * 고정 첫 단계(시작 전)는 이름만 바꾼다. 옮기기·삭제 버튼이 없고 바로 뒤 단계도 그 앞으로 가지 못한다. 서버도 막는다. 쓰는
 * 리드가 있는 단계를 지우면 서버가 거절하고 그 이유를 맨 위에 보인다.
 */
export function SalesStageEditor() {
  const { data: list = [] } = useSalesOptions('STAGE');
  const create = useCreateSalesOption();
  const rename = useRenameSalesOption();
  const reorder = useReorderSalesOptions();
  const remove = useDeleteSalesOption();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = create.isPending || rename.isPending || reorder.isPending || remove.isPending;
  const fail = (fallback: string) => (cause: unknown) =>
    setError(serverErrorMessage(cause) ?? fallback);

  const add = () => {
    const name = draft.trim();
    if (!name || list.some((option) => option.name === name)) return;
    setError(null);
    create.mutate(
      { kind: 'STAGE', name },
      {
        onSuccess: () => setDraft(''),
        onError: fail('추가하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'),
      },
    );
  };
  // 순서 변경 API 는 그 종류의 id 전부를 새 순서로 받는다. 이웃한 둘만 바꿔 보낸다.
  const move = (index: number, direction: -1 | 1) => {
    const ids = list.map((option) => option.id);
    const current = ids[index];
    const neighbour = ids[index + direction];
    if (current === undefined || neighbour === undefined) return;
    ids[index] = neighbour;
    ids[index + direction] = current;
    setError(null);
    reorder.mutate(
      { kind: 'STAGE', salesOptionIds: ids },
      { onError: fail('순서를 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.') },
    );
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">선택지</span>
      {error ? (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : null}
      {list.map((option, index) => (
        <div key={`${option.id}:${option.name}`} className="flex items-center gap-1">
          <input
            aria-label="선택지 이름"
            defaultValue={option.name}
            maxLength={30}
            onBlur={(event) => {
              const input = event.currentTarget;
              const name = input.value.trim();
              if (!name || name === option.name) {
                input.value = option.name;
                return;
              }
              setError(null);
              rename.mutate(
                { id: option.id, name },
                {
                  onError: (cause) => {
                    input.value = option.name;
                    fail('이름을 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.')(cause);
                  },
                },
              );
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.currentTarget.blur();
              }
            }}
            className={INPUT}
          />
          {option.fixedFirst ? (
            <span className="px-1.5 text-xs text-gray-400">고정</span>
          ) : (
            <>
              <button
                type="button"
                aria-label={`${option.name} 위로`}
                disabled={busy || index === 0 || list[index - 1]?.fixedFirst}
                onClick={() => move(index, -1)}
                className={SMALL_BUTTON}
              >
                위로
              </button>
              <button
                type="button"
                aria-label={`${option.name} 아래로`}
                disabled={busy || index === list.length - 1}
                onClick={() => move(index, 1)}
                className={SMALL_BUTTON}
              >
                아래로
              </button>
              <button
                type="button"
                aria-label={`${option.name} 삭제`}
                disabled={busy}
                onClick={() => {
                  setError(null);
                  remove.mutate(option.id, {
                    onError: fail('지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.'),
                  });
                }}
                className={SMALL_BUTTON}
              >
                삭제
              </button>
            </>
          )}
        </div>
      ))}
      <input
        aria-label="새 선택지"
        value={draft}
        maxLength={30}
        disabled={create.isPending}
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
        첫 단계와 쓰는 리드가 있는 단계는 지울 수 없어요.
      </p>
    </div>
  );
}
