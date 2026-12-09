import { useState } from 'react';
import { Button, Select } from '@ogonggo/ui';
import { PROPERTY_TYPES, type PropertyType } from '../model/types';

/** 새 컬럼(속성)의 이름과 타입. 목록 표의 `+` 와 상세의 `+ 속성 추가` 가 함께 쓴다. */
export function AddPropertyForm({ onAdd }: { onAdd: (name: string, type: PropertyType) => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<PropertyType>('TEXT');
  return (
    <form
      className="flex w-60 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) onAdd(name.trim(), type);
      }}
    >
      <input
        autoFocus
        aria-label="속성 이름"
        value={name}
        maxLength={50}
        onChange={(event) => setName(event.target.value)}
        placeholder="속성 이름"
        className="h-8 rounded-md border border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500"
      />
      <Select
        aria-label="타입"
        options={PROPERTY_TYPES.map((item) => ({ value: item.value, label: item.label }))}
        value={type}
        onChange={(event) => setType(event.target.value as PropertyType)}
        className="h-8 px-2 text-[13px]"
      />
      <Button type="submit" size="sm" disabled={!name.trim()}>
        추가
      </Button>
    </form>
  );
}
