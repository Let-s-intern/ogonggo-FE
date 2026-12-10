import { useRef, useState, type ReactNode } from 'react';
import { Select, cn } from '@ogonggo/ui';
import {
  PROPERTY_TYPES,
  newId,
  propertyTypeLabel,
  type PropertyType,
  type SalesTableProperty,
} from '@/entities/sales-table/model/types';
import type { PropertyColumn } from '@/entities/sales-table/model/value';
import { MenuButton, Popover } from '@/shared/ui/Popover';

/**
 * 컬럼 머리. 칸 전체가 버튼이고 누르면 노션처럼 그 컬럼의 메뉴가 뜬다 — 위에 이름·타입(사용자 컬럼만), 아래에 정렬·필터·
 * 숨기기·삭제. 기본 컬럼은 서버 칸이라 이름과 타입을 바꾸지 않는다(선택지는 부르는 쪽이 `settings` 로 고치게 할 수 있다).
 * 읽기만 되는 컬럼은 머리 글자도 옅다.
 */
export function ColumnMenu({
  column,
  isTitle,
  property,
  settings,
  onSort,
  onFilter,
  onHide,
  onChangeProperty,
  onDeleteProperty,
}: {
  column: PropertyColumn & { builtIn: boolean };
  /** 행 이름 칸(노션의 제목 칸). 숨길 수 없다. */
  isTitle: boolean;
  /** 사용자 컬럼일 때만 있다. */
  property?: SalesTableProperty;
  /** 기본 컬럼의 설정(선택지 편집 등). 메뉴 맨 위에 둔다. */
  settings?: ReactNode;
  onSort: (direction: 'asc' | 'desc') => void;
  onFilter: () => void;
  onHide: () => void;
  onChangeProperty: (property: SalesTableProperty) => void;
  onDeleteProperty: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const run = (action: () => void) => () => {
    action();
    close();
  };

  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex h-[34px] w-full items-center px-2 text-left text-[13px] font-normal hover:bg-gray-100',
          column.editable ? 'text-gray-500' : 'text-gray-400',
          // 행 이름 칸의 머리. 다른 속성 머리와 갈리게 진하게 둔다.
          isTitle && 'font-semibold text-gray-800',
          open && 'bg-gray-100',
        )}
      >
        <span className="truncate">{column.name}</span>
      </button>
      {open ? (
        <Popover anchor={anchor} onClose={close} className={cn('p-1', settings ? 'w-80' : 'w-64')}>
          {property ? <PropertyEditor property={property} onChange={onChangeProperty} /> : null}
          {settings ? (
            <div className="mb-1 border-b border-gray-100 px-1 pt-1 pb-2">{settings}</div>
          ) : null}
          <p className="px-2 pt-1 pb-1.5 text-xs text-gray-400">
            {propertyTypeLabel(column.type)}
            {column.builtIn ? ' · 기본 컬럼' : ''}
            {column.editable ? '' : ' · 기록에서 계산되어 읽기만 해요'}
          </p>
          <MenuButton onClick={run(() => onSort('asc'))}>오름차순 정렬</MenuButton>
          <MenuButton onClick={run(() => onSort('desc'))}>내림차순 정렬</MenuButton>
          <MenuButton onClick={run(onFilter)}>필터</MenuButton>
          {isTitle ? null : <MenuButton onClick={run(onHide)}>숨기기</MenuButton>}
          {property ? (
            <MenuButton tone="danger" onClick={run(onDeleteProperty)}>
              속성 삭제
            </MenuButton>
          ) : null}
        </Popover>
      ) : null}
    </>
  );
}

/** 사용자 컬럼의 이름·타입·선택지. 바꾸는 즉시 저장한다(이름은 칸을 벗어나거나 Enter 를 누를 때). */
function PropertyEditor({
  property,
  onChange,
}: {
  property: SalesTableProperty;
  onChange: (property: SalesTableProperty) => void;
}) {
  const [name, setName] = useState(property.name);
  const [optionName, setOptionName] = useState('');
  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== property.name) onChange({ ...property, name: trimmed });
    else setName(property.name);
  };
  const hasOptions = property.type === 'SELECT' || property.type === 'MULTI_SELECT';
  const options = property.options;
  const addOption = () => {
    const trimmed = optionName.trim();
    if (!trimmed || options.some((option) => option.name === trimmed)) return;
    onChange({ ...property, options: [...options, { id: newId('o'), name: trimmed }] });
    setOptionName('');
  };

  return (
    <div className="mb-1 flex flex-col gap-2 border-b border-gray-100 px-1 pt-1 pb-2">
      <input
        aria-label="속성 이름"
        value={name}
        maxLength={50}
        onChange={(event) => setName(event.target.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) commitName();
        }}
        className="h-8 rounded-md border border-gray-300 bg-gray-50 px-2 text-[13px] outline-none focus:border-blue-500 focus:bg-white"
      />
      <Select
        aria-label="타입"
        options={PROPERTY_TYPES.map((item) => ({ value: item.value, label: item.label }))}
        value={property.type}
        onChange={(event) =>
          onChange({
            ...property,
            type: event.target.value as PropertyType,
          })
        }
        className="h-8 px-2 text-[13px]"
      />
      <p className="text-[11px] text-gray-400">
        타입을 바꾸면 맞지 않는 값은 비어 보여요. 값은 지우지 않아요.
      </p>
      {hasOptions ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">옵션</span>
          {options.map((option) => (
            <div key={option.id} className="flex items-center gap-1">
              <input
                aria-label="옵션 이름"
                defaultValue={option.name}
                onBlur={(event) => {
                  const trimmed = event.target.value.trim();
                  if (trimmed && trimmed !== option.name) {
                    onChange({
                      ...property,
                      options: options.map((item) =>
                        item.id === option.id ? { ...item, name: trimmed } : item,
                      ),
                    });
                  }
                }}
                className="h-7 min-w-0 flex-1 rounded border border-gray-200 px-2 text-[13px] outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...property,
                    options: options.filter((item) => item.id !== option.id),
                  })
                }
                className="rounded px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-100"
              >
                삭제
              </button>
            </div>
          ))}
          <input
            aria-label="새 옵션"
            value={optionName}
            onChange={(event) => setOptionName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                addOption();
              }
            }}
            placeholder="+ 옵션 추가 (Enter)"
            className="h-7 rounded border border-dashed border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500"
          />
        </div>
      ) : null}
    </div>
  );
}
