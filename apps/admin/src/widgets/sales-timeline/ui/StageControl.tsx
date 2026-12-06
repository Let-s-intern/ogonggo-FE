import { useState } from 'react';
import { Button, Callout, Input, Select } from '@ogonggo/ui';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 단계 바꾸기(리드·고객사 상세 공용). 단계를 고르면 변경 메모에 남길 내용을 적는 줄이 열리고, `변경` 을 눌러야 보낸다.
 * 서버가 `STAGE_CHANGE` 타임라인 메모를 함께 남기고 내용은 비워도 된다. 현재 단계를 다시 고르면 아무것도 하지 않는다.
 */
export function StageControl({
  value,
  options,
  pending,
  error,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  pending: boolean;
  error: unknown;
  onChange: (stage: string, content: string | undefined, done: () => void) => void;
}) {
  const [next, setNext] = useState<string | null>(null);
  const [content, setContent] = useState('');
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
          value={next ?? value}
          disabled={pending}
          onChange={(event) => setNext(event.target.value === value ? null : event.target.value)}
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
              onClick={() => onChange(next, content.trim() || undefined, reset)}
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
