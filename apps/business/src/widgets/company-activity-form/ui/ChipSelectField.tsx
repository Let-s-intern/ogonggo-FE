'use client';

import type { ActivityOption } from '@ogonggo/api';
import { Chip } from '@ogonggo/ui';

export interface ChipSelectFieldProps {
  label: string;
  required?: boolean;
  options: readonly ActivityOption[];
  values: readonly string[];
  onChange: (values: string[]) => void;
}

/** 여러 개를 고르는 칩 묶음. 고른 순서대로 저장한다. 분야는 첫 값이 대표 분야다. */
export function ChipSelectField({
  label,
  required = false,
  options,
  values,
  onChange,
}: ChipSelectFieldProps) {
  return (
    <fieldset className="pb-4">
      <legend className="pb-1.5 text-sm font-medium text-gray-700">
        {label}
        {required ? <span className="pl-0.5 text-error">*</span> : null}
        <span className="pl-1.5 text-xs font-normal text-gray-400">여러 개 선택</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = values.includes(option.value);
          return (
            <Chip
              key={option.value}
              tone={selected ? 'blue' : 'gray'}
              aria-pressed={selected}
              onClick={() =>
                onChange(
                  selected
                    ? values.filter((value) => value !== option.value)
                    : [...values, option.value],
                )
              }
            >
              {option.label}
            </Chip>
          );
        })}
      </div>
    </fieldset>
  );
}
