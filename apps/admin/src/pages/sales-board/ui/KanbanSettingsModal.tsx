import { useState } from 'react';
import { Button, Checkbox, Field, Input, Modal, Select } from '@ogonggo/ui';
import {
  type DealKanban,
  type KanbanColumn,
  NO_VALUE,
  groupByOptions,
  orderedColumns,
} from '@/entities/sales-deal/model/kanban';
import type { SalesTableProperty } from '@/entities/sales-table/model/types';

const NAME_MAX = 30;

/**
 * 커스텀 칸반 설정 창(PRD `prd-sales-deal-contract-split.md` 4장). 탭 이름, 칸을 나눌 기준, 칸 순서와 숨김, 탭 순서를 정하고
 * 지운다. 새 칸반이면 `kanban` 이 없고 지우기·탭 순서가 없다(맨 뒤에 붙는다).
 *
 * 기준을 바꾸면 칸이 달라져 칸 순서·숨김을 비운다. 저장하면 부르는 쪽이 딜 표 문서에 칸반 목록을 통째로 저장한다.
 */
export function KanbanSettingsModal({
  kanban,
  position,
  count,
  properties,
  columnsOf,
  onSave,
  onDelete,
  onClose,
}: {
  /** 고칠 칸반. 없으면 새로 만든다. */
  kanban?: DealKanban;
  /** 지금 탭 위치(0부터, 커스텀 칸반 사이). */
  position: number;
  /** 커스텀 칸반 수. */
  count: number;
  properties: SalesTableProperty[];
  /** 기준의 모든 칸(기본 순서). 지운 속성이면 `null`. */
  columnsOf: (groupBy: string) => KanbanColumn[] | null;
  onSave: (kanban: Omit<DealKanban, 'id'>, position: number) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const choices = groupByOptions(properties);
  const [name, setName] = useState(kanban?.name ?? '새 칸반');
  const [groupBy, setGroupBy] = useState(kanban?.groupBy ?? 'manager');
  const [order, setOrder] = useState<string[]>(kanban?.order ?? []);
  const [hidden, setHidden] = useState<string[]>(kanban?.hidden ?? []);
  const [tabPosition, setTabPosition] = useState(position);
  const columns = orderedColumns(columnsOf(groupBy) ?? [], order);
  const nameMissing = name.trim() === '';

  const move = (index: number, offset: number) => {
    const keys = columns.map((column) => column.key);
    keys.splice(index + offset, 0, ...keys.splice(index, 1));
    setOrder(keys);
  };

  return (
    <Modal
      open
      title={kanban ? '칸반 설정' : '칸반 추가'}
      description="팀 모두에게 같은 칸반이 보여요. 카드를 다른 칸에 끌어 놓으면 그 딜의 값이 바뀌어요."
      onClose={onClose}
      className="w-[min(32rem,calc(100vw-2rem))]"
    >
      <form
        className="flex flex-col gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          if (nameMissing) return;
          onSave({ name: name.trim(), groupBy, order, hidden }, tabPosition);
        }}
      >
        <Field
          label="탭 이름"
          htmlFor="kanban-name"
          required
          error={nameMissing ? '탭 이름을 넣어 주세요.' : undefined}
        >
          <Input
            id="kanban-name"
            maxLength={NAME_MAX}
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          label="칸 나누기"
          htmlFor="kanban-group-by"
          hint="딜 단계, 딜 담당자, 딜 표의 선택 속성 중에서 골라요."
        >
          <Select
            id="kanban-group-by"
            options={[
              ...(choices.some((choice) => choice.key === groupBy)
                ? []
                : [{ value: groupBy, label: '지운 속성' }]),
              ...choices.map((choice) => ({ value: choice.key, label: choice.name })),
            ]}
            value={groupBy}
            onChange={(event) => {
              setGroupBy(event.target.value);
              setOrder([]);
              setHidden([]);
            }}
          />
        </Field>
        <section className="flex flex-col gap-1.5 pb-4">
          <h3 className="text-sm font-semibold text-gray-900">칸 순서와 보이기</h3>
          {columns.length === 0 ? (
            <p className="text-sm text-gray-500">고른 기준에 칸이 없어요.</p>
          ) : (
            <ul className="flex max-h-72 flex-col divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200">
              {columns.map((column, index) => (
                <li key={column.key} className="flex items-center gap-2 px-3 py-1.5">
                  <Checkbox
                    label={column.name}
                    labelClassName={column.key === NO_VALUE ? 'text-gray-500' : undefined}
                    checked={!hidden.includes(column.key)}
                    onChange={(on) =>
                      setHidden((current) =>
                        on ? current.filter((key) => key !== column.key) : [...current, column.key],
                      )
                    }
                    className="min-w-0 flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`${column.name} 위로`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    위로
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`${column.name} 아래로`}
                    disabled={index === columns.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    아래로
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {kanban && count > 1 ? (
          <Field label="탭 순서" htmlFor="kanban-position" hint="기본 칸반은 늘 맨 앞이에요.">
            <Select
              id="kanban-position"
              options={Array.from({ length: count }, (_, index) => ({
                value: String(index),
                label: `${index + 2}번째 탭`,
              }))}
              value={String(tabPosition)}
              onChange={(event) => setTabPosition(Number(event.target.value))}
            />
          </Field>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-error"
              onClick={() => {
                if (window.confirm(`칸반 '${kanban?.name}' 을(를) 지울까요? 딜은 그대로 남아요.`)) {
                  onDelete();
                }
              }}
            >
              칸반 지우기
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" size="sm" disabled={nameMissing}>
              {kanban ? '저장' : '만들기'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
