import { cn } from '@ogonggo/ui';

/**
 * 두세 칸이 붙은 한 덩어리 토글(segmented). 붙어 있어 "이 중 하나" 로 읽힌다. 메모 구분(기록·예정)과 세일즈 보드
 * 캘린더의 월간·주간이 같은 모양을 쓴다.
 */
export function SegmentedToggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** 묶음 이름. 화면에는 보이지 않고 스크린 리더가 읽는다. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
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
