import { useRef, useState } from 'react';
import { Callout } from '@ogonggo/ui';
import {
  useSalesTableEditor,
  useUpdateCustomFields,
} from '@/entities/sales-table/api/useSalesTable';
import type { CustomFields } from '@/entities/sales-table/model/types';
import { customValue, propertyColumn } from '@/entities/sales-table/model/value';
import { AddPropertyForm } from '@/entities/sales-table/ui/AddPropertyForm';
import { PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { Popover } from '@/shared/ui/Popover';

/**
 * 상세의 속성 줄(노션의 페이지 속성). 세일즈 보드 목록 표에서 만든 컬럼을 이름 · 값 줄로 모두 보이고 그 자리에서 고친다. 표에서
 * 숨긴 컬럼도 보인다 — 숨기기는 표의 뷰 설정이고 값은 이 행에 있다. 여기서 더한 속성은 표에도 새 컬럼으로 생긴다.
 *
 * 값은 리드 상세의 `customFields`(JSON)를 읽고, 고치면 보드 카드와 이 상세를 함께 낙관적으로 바꾼다. 표 문서와 값 API 는
 * 아직 백엔드에 없어 목으로만 돈다(`entities/sales-table`).
 */
export function CustomPropertiesSection({
  salesLeadId,
  customFields,
}: {
  salesLeadId: number;
  customFields: CustomFields | null | undefined;
}) {
  const [error, setError] = useState<unknown>(null);
  const { table, addProperty, createOption } = useSalesTableEditor(setError);
  const update = useUpdateCustomFields();
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-bold text-gray-900">속성</h3>
      {error ? (
        <Callout tone="error">{serverErrorMessage(error) ?? '저장하지 못했습니다.'}</Callout>
      ) : null}
      {table.properties.length === 0 ? (
        <p className="py-1 text-sm text-gray-400">목록 표에서 만든 컬럼이 여기 속성으로 보여요.</p>
      ) : (
        <dl className="flex flex-col">
          {table.properties.map((property) => (
            <div key={property.id} className="grid grid-cols-[9rem_minmax(0,1fr)] items-start">
              <dt className="truncate px-2 py-[7px] text-sm text-gray-500" title={property.name}>
                {property.name}
              </dt>
              <dd className="rounded">
                <PropertyCell
                  column={propertyColumn(property)}
                  value={customValue(property, customFields?.[property.id])}
                  onSave={(value) =>
                    update.mutate(
                      { salesLeadId, values: { [property.id]: value } },
                      { onError: setError },
                    )
                  }
                  onCreateOption={(name) => createOption(property.id, name)}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <button
        ref={addButton}
        type="button"
        onClick={() => setAdding((current) => !current)}
        className="self-start rounded px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
      >
        + 속성 추가
      </button>
      {adding ? (
        <Popover anchor={addButton} onClose={() => setAdding(false)}>
          <AddPropertyForm
            onAdd={(name, type) => {
              addProperty(name, type);
              setAdding(false);
            }}
          />
        </Popover>
      ) : null}
    </section>
  );
}
