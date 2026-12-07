import { useState, type FormEvent } from 'react';
import { HttpError } from '@ogonggo/api';
import { Badge, Button, Input } from '@ogonggo/ui';
import {
  useDeleteSalesOption,
  useRenameSalesOption,
} from '@/entities/sales-option/api/useSalesOptionMutations';
import type { SalesOption } from '@/entities/sales-option/model/options';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 서버 규칙(`MAX_NAME_LENGTH`)과 같은 길이. 넘는 글자는 입력에서 막는다. */
export const SALES_OPTION_NAME_MAX_LENGTH = 30;

export interface SalesOptionRowProps {
  option: SalesOption;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** 이 종류의 순서 변경이 진행 중인지. 끝나 목록을 다시 읽기 전에 또 옮기면 낡은 순서를 보내므로 막는다. */
  moving: boolean;
  onMove: (direction: -1 | 1) => void;
}

/**
 * 옵션 한 줄. 이름 수정과 삭제를 줄마다 따로 부르는 것은 진행 중·실패 표시가 그 줄에만 붙어야 해서다.
 *
 * 고정 첫 단계(시작 전)는 옮기기·삭제 버튼이 없고 이름만 고친다. 서버도 막지만, 누를 수 있는 버튼을 두면 운영자는 거절을
 * 보고서야 안다.
 *
 * 삭제 버튼은 쓰는 수가 있어도 누를 수 있다. 이 목록의 쓰는 수는 읽은 때의 값이라 그사이 바뀌었을 수 있고, 막을지는 서버가
 * 정한다. 거절되면 서버 사유와 다시 읽은 쓰는 수를 함께 보여 준다.
 */
export function SalesOptionRow({
  option,
  canMoveUp,
  canMoveDown,
  moving,
  onMove,
}: SalesOptionRowProps) {
  const rename = useRenameSalesOption();
  const remove = useDeleteSalesOption();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const busy = rename.isPending || remove.isPending;

  const startEdit = () => {
    remove.reset();
    rename.reset();
    setDraft(option.name);
    setEditing(true);
  };

  const cancelEdit = () => {
    rename.reset();
    setEditing(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    // 그대로면 부르지 않는다. 서버는 같은 이름으로 바꾸는 것도 받지만 보드·리드 화면을 괜히 다시 읽게 된다.
    if (name === option.name) {
      setEditing(false);
      return;
    }
    rename.mutate({ id: option.id, name }, { onSuccess: () => setEditing(false) });
  };

  const confirmDelete = () => {
    if (!window.confirm(`"${option.name}" 옵션을 지울까요?`)) return;
    rename.reset();
    remove.mutate(option.id);
  };

  const renameError = rename.isError
    ? (serverErrorMessage(rename.error) ?? '이름을 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
    : undefined;
  // 삭제의 409 는 쓰는 카드나 메모가 있다는 거절뿐이다. 실패하면 목록을 다시 읽으므로 쓰는 수는 거절 시점의 값이다.
  const deleteError = remove.isError
    ? `${serverErrorMessage(remove.error) ?? '지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}${
        remove.error instanceof HttpError && remove.error.status === 409
          ? ` (쓰는 곳 ${option.usageCount})`
          : ''
      }`
    : undefined;
  const error = renameError ?? deleteError;

  return (
    <li className="flex flex-col gap-1 py-2.5">
      {editing ? (
        <form onSubmit={submit} className="flex items-center gap-2">
          <Input
            aria-label={`${option.name} 새 이름`}
            aria-invalid={rename.isError}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (rename.isError) rename.reset();
            }}
            maxLength={SALES_OPTION_NAME_MAX_LENGTH}
            disabled={rename.isPending}
            autoFocus
            className="h-9 flex-1 px-3 text-sm"
          />
          <Button type="submit" size="sm" disabled={rename.isPending || !draft.trim()}>
            {rename.isPending ? '저장 중' : '저장'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={cancelEdit}
            disabled={rename.isPending}
          >
            취소
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">
            {option.name}
          </span>
          {option.fixedFirst ? <Badge tone="neutral">고정</Badge> : null}
          <span className="shrink-0 pr-2 text-xs text-gray-500">쓰는 곳 {option.usageCount}</span>
          {option.fixedFirst ? null : (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${option.name} 위로`}
                disabled={busy || moving || !canMoveUp}
                onClick={() => onMove(-1)}
              >
                위로
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${option.name} 아래로`}
                disabled={busy || moving || !canMoveDown}
                onClick={() => onMove(1)}
              >
                아래로
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`${option.name} 이름 수정`}
            disabled={busy}
            onClick={startEdit}
          >
            이름 수정
          </Button>
          {option.fixedFirst ? null : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`${option.name} 삭제`}
              disabled={busy}
              onClick={confirmDelete}
              className="text-red-600"
            >
              {remove.isPending ? '지우는 중' : '삭제'}
            </Button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </li>
  );
}
