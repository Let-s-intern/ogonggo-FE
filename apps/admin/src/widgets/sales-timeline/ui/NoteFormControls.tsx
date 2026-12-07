import { useEffect, useRef, useState } from 'react';
import { Checkbox, cn } from '@ogonggo/ui';
import type { SalesOption } from '@/entities/sales-option/model/options';

/**
 * 메모 구분(기록·예정) 토글. 두 칸이 붙은 한 덩어리라 "둘 중 하나" 로 읽힌다. 전에는 메모 채널과 같은 칩이라 여러 개
 * 고르는 채널과 구분이 안 됐다.
 */
export function NoteTypeToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="메모 구분"
      className="inline-flex h-9 overflow-hidden rounded-md border border-gray-300 bg-white"
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'px-3 text-sm font-medium transition-colors',
              index > 0 && 'border-l border-gray-300',
              selected ? 'bg-blue-500 text-white' : 'text-gray-600 hover:bg-gray-50',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 메모 채널 고르기. 여러 개를 고르는 것이라 체크 목록을 드롭다운으로 연다. 닫혀 있을 때는 고른 채널 이름을 쉼표로 잇고,
 * 없으면 `채널` 이다. 바깥을 누르거나 Esc 로 닫힌다. Esc 는 목록만 닫고 위로 올리지 않는다 — 올리면 상세 모달까지 닫힌다.
 */
export function NoteChannelPicker({
  options,
  value,
  onToggle,
}: {
  options: readonly SalesOption[];
  value: readonly number[];
  onToggle: (channelOptionId: number) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [isOpen]);

  const selectedNames = options
    .filter((option) => value.includes(option.id))
    .map((option) => option.name);

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) {
          event.preventDefault();
          event.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-label="메모 채널"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className={cn(
          'flex h-9 max-w-56 items-center gap-1 rounded-md border border-gray-300 bg-white px-3 text-sm',
          'transition-colors hover:border-gray-400',
        )}
      >
        <span className={cn('truncate', selectedNames.length === 0 && 'text-gray-400')}>
          {selectedNames.length > 0 ? selectedNames.join(', ') : '채널'}
        </span>
        <span
          aria-hidden="true"
          className="icon-[lucide--chevron-down] size-4 shrink-0 text-gray-500"
        />
      </button>
      {isOpen ? (
        <div
          role="group"
          aria-label="메모 채널 목록"
          className="absolute top-full left-0 z-10 mt-1 flex min-w-40 flex-col gap-2 rounded-md border border-gray-200 bg-white p-3 shadow-lg"
        >
          {options.map((option) => (
            <Checkbox
              key={option.id}
              checked={value.includes(option.id)}
              onChange={() => onToggle(option.id)}
              label={option.name}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
