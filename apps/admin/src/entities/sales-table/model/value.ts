import type { PropertyOption, PropertyType, SalesTableProperty } from './types';

/** 칸 값 하나. 컬럼 타입마다 모양이 다르다(글자·숫자·체크·선택지 id 목록). 없으면 `null` 이다. */
export type CellValue = string | number | boolean | string[] | null;

/** 칸 편집기가 아는 컬럼. 목록 표의 기본 컬럼과 사용자 컬럼, 상세의 속성 줄이 모두 이 모양이다. */
export interface PropertyColumn {
  key: string;
  name: string;
  type: PropertyType;
  editable: boolean;
  /** 선택·다중 선택의 선택지. 순서가 정렬 순서이자 칩 색 순서다. */
  options?: PropertyOption[];
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 사용자 컬럼 값. JSON 이라 아무 모양이나 올 수 있어 타입에 맞지 않으면 빈 값으로 본다. 지운 선택지도 빈 값이다. */
export function customValue(property: SalesTableProperty, raw: unknown): CellValue {
  const optionIds = new Set(property.options?.map((option) => option.id));
  switch (property.type) {
    case 'text':
    case 'url':
      return typeof raw === 'string' && raw ? raw : null;
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    case 'date':
      return typeof raw === 'string' && DATE_PATTERN.test(raw) ? raw : null;
    case 'select':
      return typeof raw === 'string' && optionIds.has(raw) ? raw : null;
    case 'multiSelect': {
      const ids = Array.isArray(raw) ? raw.filter((id) => optionIds.has(id)) : [];
      return ids.length > 0 ? ids : null;
    }
    case 'checkbox':
      return raw === true;
  }
}

export const isEmptyValue = (value: CellValue) =>
  value === null || value === '' || (Array.isArray(value) && value.length === 0);

/** 사용자 컬럼을 칸 편집기용 컬럼으로. */
export const propertyColumn = (property: SalesTableProperty): PropertyColumn => ({
  key: property.id,
  name: property.name,
  type: property.type,
  editable: true,
  options: property.options ?? [],
});
