import { useId, useState, type KeyboardEvent } from 'react';
import { Input } from '@ogonggo/ui';
import { useSalesLeadCompanyCandidates } from '@/entities/sales-lead/api/useSalesLeads';

export interface CompanyNameComboboxProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}

/**
 * 회사명 입력 + 기존 회사 후보. 글자를 치면 이미 있는 회사가 후보로 뜨고, 고르면 그 회사의 표기가 칸에 채워진다.
 * 후보를 고르지 않으면 친 글자가 그대로 새 회사의 이름이다. 같은 회사를 다르게 적은 행은 후보 하나로 묶이고, 리드와 고객사를 가리지 않는다.
 *
 * 키보드: 위·아래로 후보를 옮기고, Enter 로 고르고, Esc 로 목록만 닫는다(모달은 닫지 않는다). 후보가 강조되지
 * 않았을 때 Enter 는 폼 저장이다. 목록은 글자를 칠 때만 열린다. 처음 열렸을 때 채워져 있던 값은 후보를 띄우지 않는다.
 */
export function CompanyNameCombobox({
  id,
  value,
  onChange,
  placeholder,
  maxLength,
}: CompanyNameComboboxProps) {
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { data: candidates = [] } = useSalesLeadCompanyCandidates(value, isOpen);

  const isVisible = isOpen && candidates.length > 0;
  const activeIndex = active < candidates.length ? active : -1;
  const optionId = (index: number) => `${listId}-option-${index}`;

  const choose = (name: string) => {
    onChange(name);
    setIsOpen(false);
    setActive(-1);
  };

  const move = (step: 1 | -1) => {
    if (!isVisible) {
      setIsOpen(true);
      setActive(step === 1 ? 0 : candidates.length - 1);
      return;
    }
    setActive((activeIndex + step + candidates.length) % candidates.length);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (candidates.length === 0) return;
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && isVisible && activeIndex >= 0) {
      event.preventDefault();
      choose(candidates[activeIndex]!.name);
    } else if (event.key === 'Escape' && isVisible) {
      // 목록만 닫는다. 모달까지 닫히지 않게 위로 올리지 않는다.
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={isVisible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={isVisible && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setIsOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setIsOpen(false)}
        placeholder={placeholder}
        maxLength={maxLength}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="기존 회사"
        hidden={!isVisible}
        className="absolute left-0 right-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg"
      >
        {candidates.map((candidate, index) => (
          <li
            key={candidate.name}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            // 입력 칸의 초점을 잃지 않게 누르는 순간의 기본 동작을 막는다.
            onMouseDown={(event) => {
              event.preventDefault();
              choose(candidate.name);
            }}
            onMouseEnter={() => setActive(index)}
            className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm text-gray-900 ${
              index === activeIndex ? 'bg-blue-50' : ''
            }`}
          >
            <span>{candidate.name}</span>
            <span className="text-xs text-gray-500">담당자 {candidate.count}명</span>
          </li>
        ))}
      </ul>
      <span className="sr-only" aria-live="polite">
        {isVisible ? `기존 회사 후보 ${candidates.length}개` : ''}
      </span>
    </div>
  );
}
