import { Button, Input, Select, type SelectOption } from '@ogonggo/ui';
import { MAX_ADDITIONAL_CONTACTS, type SalesLeadContactLine } from '../model/request';

/**
 * 추가 연락수단 줄 고치기(링크드인 + 주소, 카카오톡 + 아이디 같은 줄). 폼 모달과 상세의 더블클릭 수정이 함께 쓴다.
 *
 * `+ 추가` 를 누르면 종류 드롭다운만 있는 줄이 생기고, 종류를 고르면 값 칸이 열린다. 줄마다 지울 수 있고 순서는 적은
 * 순서다. 서버 한도(20줄)에 닿으면 더 추가하지 못한다. 종류를 고르지 않았거나 값이 빈 줄은 저장할 때 보내지 않는다
 * (`toRequest`).
 */
export function AdditionalContactsEditor({
  lines,
  onChange,
  channels,
  disabled = false,
  autoFocusFirst = false,
}: {
  lines: SalesLeadContactLine[];
  onChange: (lines: SalesLeadContactLine[]) => void;
  /** 종류 선택지(추가 연락수단 옵션). 지금 줄의 종류가 목록에 없으면 부르는 쪽이 한 칸 더해 넘긴다(`optionChoices`). */
  channels: SelectOption[];
  disabled?: boolean;
  /** 열자마자 첫 줄 종류 칸에 포커스를 둔다(더블클릭 수정). */
  autoFocusFirst?: boolean;
}) {
  const update = (index: number, patch: Partial<SalesLeadContactLine>) =>
    onChange(lines.map((line, at) => (at === index ? { ...line, ...patch } : line)));
  const full = lines.length >= MAX_ADDITIONAL_CONTACTS;

  return (
    <div className="flex flex-col gap-2">
      {lines.map((line, index) => (
        // 줄 자리가 키다. 가운데 줄을 지우면 뒤 줄 칸이 앞으로 당겨지지만, 칸 값은 모두 `lines` 에서 와서 어긋나지 않는다.
        <div key={index} className="flex items-center gap-2">
          <Select
            autoFocus={autoFocusFirst && index === 0}
            aria-label={`추가 연락수단 ${index + 1} 종류`}
            className="w-36 shrink-0"
            options={[{ value: '', label: '종류 선택' }, ...channels]}
            value={line.channelOptionId}
            disabled={disabled}
            onChange={(event) => update(index, { channelOptionId: event.target.value })}
          />
          {line.channelOptionId ? (
            <Input
              aria-label={`추가 연락수단 ${index + 1} 값`}
              value={line.value}
              readOnly={disabled}
              maxLength={255}
              placeholder="예: 링크드인 주소, 카카오톡 아이디"
              onChange={(event) => update(index, { value: event.target.value })}
              className="min-w-0 flex-1"
            />
          ) : (
            <span className="flex-1 text-xs text-gray-500">종류를 고르면 값을 적을 수 있어요.</span>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            aria-label={`추가 연락수단 ${index + 1} 지우기`}
            onClick={() => onChange(lines.filter((_, at) => at !== index))}
          >
            지우기
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled || full}
          onClick={() => onChange([...lines, { channelOptionId: '', value: '' }])}
        >
          + 추가
        </Button>
        {full ? (
          <span className="text-xs text-gray-500">
            {MAX_ADDITIONAL_CONTACTS}줄까지 둘 수 있어요.
          </span>
        ) : null}
      </div>
    </div>
  );
}
