import { useState } from 'react';
import { Button, Callout, Field, Modal, Select } from '@ogonggo/ui';
import type { LeadMoveChange } from '@/entities/sales-deal/model/leadKanban';
import type { SalesLeadBulkResult } from '@/entities/sales-lead/api/useSalesLeads';
import { SALES_LEAD_KIND_OPTIONS, salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import type { BoardLead } from '@/entities/sales-board/model/board';
import type { PropertyOption } from '@/entities/sales-table/model/types';
import { type CellValue, isEmptyValue } from '@/entities/sales-table/model/value';
import { CellDisplay, PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { formatCount } from '@/shared/lib/format';
import type { LeadColumn } from '../model/table';
import { useBulkChangeSalesLeads } from './useBulkChangeSalesLeads';

/** 구분 칸. 표에는 없지만(탭이 구분이다) 여러 행을 리드 ↔ 고객사로 옮길 때 고른다. */
const KIND_COLUMN: LeadColumn = {
  key: 'kind',
  name: '구분',
  type: 'SELECT',
  builtIn: true,
  editable: true,
  value: (row) => row.kind,
  options: SALES_LEAD_KIND_OPTIONS.map((option) => ({ id: option.value, name: option.label })),
};

/** 여러 행을 함께 바꿀 수 있는 기본 칸. 단계·구분은 비울 수 없다. */
const BUILT_IN_KEYS = ['stage', 'manager', 'category'];
const REQUIRED_KEYS = ['stage', 'kind'];

/** 결과에 이름을 적을 실패 행의 최대 수. */
const MAX_FAILED_SHOWN = 20;

/** 고른 칸과 값을 저장할 값으로. 값을 고르지 않았는데 비울 수 없는 칸이면 `null`. */
function changeOf(column: LeadColumn, value: CellValue): LeadMoveChange | null {
  const id = typeof value === 'string' ? value : '';
  switch (column.key) {
    case 'stage':
      return id ? { kind: 'stage', stageOptionId: Number(id) } : null;
    case 'kind':
      return id === 'LEAD' || id === 'CUSTOMER' ? { kind: 'leadKind', value: id } : null;
    case 'manager':
      return { kind: 'replace', field: 'managerUserId', value: id };
    case 'category':
      return { kind: 'replace', field: 'categoryOptionId', value: id };
    default:
      return { kind: 'custom', values: { [column.key]: value } };
  }
}

/**
 * 리드 표에서 고른 행의 `값 바꾸기`(2026-12-17 사용자). 칸을 고르고, 새 값을 고르고, 확인하면 고른 행 모두를 그 값으로
 * 바꾼다. 바꿀 수 있는 칸은 단계·구분·담당자·카테고리와 리드 표 사용자 열이다. 값은 표의 칸 편집기(`PropertyCell`)로
 * 고른다.
 *
 * 행마다 차례로 저장하므로(`useBulkChangeSalesLeads`) 도는 동안 끝낸 수를 보이고, 끝나면 성공·실패 건수와 실패한 행의
 * 이유를 보인다. 도는 동안은 닫히지 않는다. `onClose` 는 한 번이라도 돌렸는지를 받아, 돌렸으면 부르는 쪽이 고르기를 푼다.
 */
export function BulkChangeModal({
  rows,
  columns,
  noun,
  optionCreator,
  onClose,
}: {
  rows: BoardLead[];
  /** 표의 모든 칸. 이 중 여러 행을 함께 바꿀 수 있는 칸만 고르게 한다. */
  columns: LeadColumn[];
  /** 행의 이름(`리드`·`고객사`). */
  noun: string;
  optionCreator: (
    column: LeadColumn,
  ) => ((name: string) => Promise<PropertyOption> | PropertyOption) | undefined;
  onClose: (ran: boolean) => void;
}) {
  const fields = [
    ...columns.filter((column) => BUILT_IN_KEYS.includes(column.key)),
    KIND_COLUMN,
    ...columns.filter((column) => !column.builtIn && column.editable),
  ];
  const [fieldKey, setFieldKey] = useState(fields[0]?.key ?? '');
  const field = fields.find((column) => column.key === fieldKey);
  const [value, setValue] = useState<CellValue>(null);
  const [result, setResult] = useState<SalesLeadBulkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bulk = useBulkChangeSalesLeads();

  const required = field ? REQUIRED_KEYS.includes(field.key) : false;
  const change = field ? changeOf(field, value) : null;
  const names = new Map(rows.map((row) => [row.id, salesLeadDisplayName(row)]));

  const pickField = (key: string) => {
    setFieldKey(key);
    // 체크박스는 빈 값이 없고 끈 상태가 값이다.
    setValue(fields.find((column) => column.key === key)?.type === 'CHECKBOX' ? false : null);
  };

  const confirm = async () => {
    if (!change || bulk.isPending) return;
    setError(null);
    try {
      setResult(
        await bulk.run(
          rows.map((row) => row.id),
          change,
        ),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '바꾸지 못했습니다.');
    }
  };

  const close = () => {
    if (!bulk.isPending) onClose(result !== null);
  };

  return (
    <Modal
      open
      title={`${noun} ${formatCount(rows.length)}건 값 바꾸기`}
      onClose={close}
      className="w-[min(32rem,calc(100vw-2rem))]"
    >
      {result ? (
        <div className="flex flex-col gap-3 text-sm">
          <p className="font-semibold text-gray-900">
            성공 {formatCount(result.succeeded)}건, 실패 {formatCount(result.failed.length)}건
          </p>
          {result.failed.length > 0 ? (
            <ul className="list-disc pl-5 text-gray-700">
              {result.failed.slice(0, MAX_FAILED_SHOWN).map((item) => (
                <li key={item.salesLeadId}>
                  {names.get(item.salesLeadId) ?? item.salesLeadId}: {item.message}
                </li>
              ))}
              {result.failed.length > MAX_FAILED_SHOWN ? (
                <li>외 {formatCount(result.failed.length - MAX_FAILED_SHOWN)}건</li>
              ) : null}
            </ul>
          ) : null}
          <div className="flex justify-end">
            <Button size="sm" onClick={close}>
              닫기
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col text-sm">
          <Field label="바꿀 칸" htmlFor="bulk-change-field">
            <Select
              id="bulk-change-field"
              value={fieldKey}
              disabled={bulk.isPending}
              onChange={(event) => pickField(event.target.value)}
              options={fields.map((column) => ({ value: column.key, label: column.name }))}
              className="w-full"
            />
          </Field>
          {field ? (
            <Field label="새 값">
              <div className="rounded-md border border-gray-300">
                <PropertyCell
                  key={field.key}
                  column={field}
                  value={value}
                  onSave={setValue}
                  onCreateOption={optionCreator(field)}
                />
              </div>
            </Field>
          ) : null}
          {field?.key === 'stage' ? (
            <p className="pb-3 text-xs text-gray-500">
              행마다 그 리드 타임라인에 상태변경 메모가 남습니다.
            </p>
          ) : null}
          {field?.key === 'kind' ? (
            <p className="pb-3 text-xs text-gray-500">구분을 바꾼 행은 다른 탭으로 옮겨 갑니다.</p>
          ) : null}
          {field && !required && isEmptyValue(value) ? (
            <p className="pb-3 text-xs text-gray-500">
              값을 고르지 않으면 고른 행의 이 칸을 비웁니다.
            </p>
          ) : null}
          <ul className="mb-3 list-disc pl-5 text-xs text-gray-600">
            {rows.slice(0, 5).map((row) => (
              <li key={row.id}>{salesLeadDisplayName(row)}</li>
            ))}
            {rows.length > 5 ? <li>외 {formatCount(rows.length - 5)}건</li> : null}
          </ul>
          {field && change ? (
            <p className="pb-3 text-gray-700">
              {formatCount(rows.length)}건의 {field.name} 값을{' '}
              {isEmptyValue(value) ? (
                '비웁니다'
              ) : (
                <>
                  <span className="inline-block align-middle">
                    {field.type === 'CHECKBOX' ? (
                      value === true ? (
                        '체크'
                      ) : (
                        '체크 해제'
                      )
                    ) : (
                      <CellDisplay column={field} value={value} />
                    )}
                  </span>
                  (으)로 바꿉니다
                </>
              )}
              .
            </p>
          ) : null}
          {error ? (
            <Callout tone="error" className="mb-3">
              {error}
            </Callout>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            {bulk.progress ? (
              <span className="mr-auto text-xs text-blue-700">
                바꾸는 중 {formatCount(bulk.progress.done)} / {formatCount(bulk.progress.total)}
              </span>
            ) : null}
            <Button size="sm" variant="secondary" onClick={close} disabled={bulk.isPending}>
              취소
            </Button>
            <Button size="sm" onClick={() => void confirm()} disabled={!change || bulk.isPending}>
              {bulk.isPending ? '바꾸는 중' : `${formatCount(rows.length)}건 바꾸기`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
