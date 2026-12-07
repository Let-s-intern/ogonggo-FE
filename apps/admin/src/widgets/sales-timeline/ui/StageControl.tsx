import { useState } from 'react';
import { Button, Callout, Input, Select } from '@ogonggo/ui';
import type { AdminSalesOptionRefResponse } from '@ogonggo/api/src/admin';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { salesOptionChoices } from '@/entities/sales-option/model/options';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 단계 바꾸기(리드·고객사 상세). 선택지는 단계 옵션이고 단계 옵션 id 를 보낸다. 단계를 고르면 변경 메모에 남길 내용을 적는
 * 줄이 열리고, `변경` 을 눌러야 보낸다. 서버가 `STAGE_CHANGE` 타임라인 메모를 함께 남기고 내용은 비워도 된다. 현재 단계를
 * 다시 고르면 아무것도 하지 않는다.
 *
 * 현재 단계가 지운 옵션이면 목록에 없어 선택 칸이 비어 보이므로, 그때는 현재 단계를 맨 앞에 끼워 이름을 그대로 보인다.
 */
export function StageControl({
  value,
  pending,
  error,
  onChange,
}: {
  value: AdminSalesOptionRefResponse;
  pending: boolean;
  error: unknown;
  onChange: (stageOptionId: number, content: string | undefined, done: () => void) => void;
}) {
  const { data: stages = [] } = useSalesOptions('STAGE');
  const [next, setNext] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const current = String(value.id);
  const choices = salesOptionChoices(stages);
  const options = choices.some((choice) => choice.value === current)
    ? choices
    : [{ value: current, label: value.name }, ...choices];
  const reset = () => {
    setNext(null);
    setContent('');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="단계 바꾸기"
          options={options}
          value={next ?? current}
          disabled={pending}
          onChange={(event) => setNext(event.target.value === current ? null : event.target.value)}
          className="h-9 w-44 text-sm"
        />
        {next ? (
          <>
            <Input
              aria-label="단계 변경 메모"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="변경 메모(선택)"
              maxLength={10000}
              className="h-9 w-56 text-sm"
            />
            <Button
              size="sm"
              disabled={pending}
              onClick={() => onChange(Number(next), content.trim() || undefined, reset)}
            >
              {pending ? '변경 중' : '변경'}
            </Button>
            <Button size="sm" variant="secondary" disabled={pending} onClick={reset}>
              취소
            </Button>
          </>
        ) : null}
      </div>
      {error ? (
        <Callout tone="error">{serverErrorMessage(error) ?? '단계를 바꾸지 못했습니다.'}</Callout>
      ) : null}
    </div>
  );
}
