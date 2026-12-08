import { useState, type ReactNode } from 'react';
import { Button, Callout, ConfirmDelete, cn } from '@ogonggo/ui';
import {
  useChangeSalesLeadKindById,
  useCreateSalesLead,
  useDeleteSalesLead,
  useReplaceSalesLeadFromDetail,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import {
  SALES_LEAD_KIND_OPTIONS,
  salesLeadDealStatusLabel,
  salesLeadDisplayName,
  salesLeadKindLabel,
} from '@/entities/sales-lead/model/labels';
import { useMoveSalesBoardCard } from '@/entities/sales-board/api/useSalesBoard';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import {
  useSalesTable,
  useSaveSalesTable,
  useUpdateCustomFields,
} from '@/entities/sales-table/api/useSalesTable';
import {
  EMPTY_TABLE,
  newId,
  type PropertyOption,
  type PropertyType,
  type SalesTableProperty,
  type SalesTableView,
} from '@/entities/sales-table/model/types';
import { salesTimelineNoteTypeLabel } from '@/entities/sales-timeline/model/labels';
import { toReplaceRequest, valuesFrom, type SalesLeadFormValues } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { type BoardLead, daysBetween, nextActionState, shortDate } from '../model/board';
import {
  TITLE_KEY,
  applyView,
  builtInColumns,
  customColumns,
  operatorsOf,
  orderColumns,
  type CellValue,
  type TableColumn,
} from '../model/table';
import { Cell } from './table/Cell';
import { ColumnMenu } from './table/ColumnMenu';
import { ViewControls } from './table/ViewControls';

/**
 * 목록 보기(노션식 표, 2026-12-08 사용자 요청). 칸반과 같은 보드 카드를 표로 보고 그 자리에서 고친다.
 *
 * - 칸을 누르면 바로 고친다. 기본 컬럼 중 회사명·이름·직함·카테고리·담당자는 리드 수정(PUT, 상세를 새로 읽어 그 칸만 바꿈),
 *   단계는 보드의 칸 옮기기, 구분은 구분 바꾸기로 저장한다. 메모·계약에서 계산되는 칸은 읽기만 한다.
 * - 사용자 컬럼은 위 막대의 `+ 컬럼` 으로 만든다. 값은 행마다 JSON(`customFields`)으로 저장되어 컬럼을 넣고 빼도 DB 모양이
 *   바뀌지 않는다. 컬럼 정의와 뷰(순서·숨김·정렬·필터)는 표 문서 하나로 저장되어 팀 모두에게 같게 보인다.
 * - 맨 아래 `+ 새로 만들기` 로 행을 더하고, 회사명 칸의 `삭제` 로 지운다.
 *
 * 표 문서와 사용자 정의 값 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-table`). 위의 필터(구분·단계·검색어 등)는
 * 서버가 걸고, 이 표의 필터·정렬은 받은 카드에 화면에서 건다.
 */
export function ListView({
  leads,
  today,
  onOpen,
}: {
  leads: BoardLead[];
  today: string;
  onOpen: (salesLeadId: number) => void;
}) {
  const { data: table = EMPTY_TABLE } = useSalesTable();
  const saveTable = useSaveSalesTable();
  const stages = useSalesOptions('STAGE').data ?? [];
  const categories = useSalesOptions('CATEGORY').data ?? [];
  const { data: managers } = useSalesManagerOptions();
  const updateCustom = useUpdateCustomFields();
  const replace = useReplaceSalesLeadFromDetail();
  const move = useMoveSalesBoardCard();
  const changeKind = useChangeSalesLeadKindById();
  const create = useCreateSalesLead();
  const remove = useDeleteSalesLead();
  const [error, setError] = useState<unknown>(null);
  const [deletingRow, setDeletingRow] = useState<BoardLead | null>(null);
  const [deletingProperty, setDeletingProperty] = useState<SalesTableProperty | null>(null);

  const { properties, view } = table;
  const columns = orderColumns(
    [
      ...builtInColumns({
        kinds: SALES_LEAD_KIND_OPTIONS.map((option) => ({ id: option.value, name: option.label })),
        stages: stages.map((option) => ({ id: String(option.id), name: option.name })),
        categories: categories.map((option) => ({ id: String(option.id), name: option.name })),
        managers: (managers ?? []).map((option) => ({ id: option.value, name: option.label })),
      }),
      ...customColumns(properties),
    ],
    view,
  );
  const shownColumns = columns.filter((column) => !view.hidden.includes(column.key));
  const rows = applyView(leads, columns, view);
  const saving =
    replace.isPending || move.isPending || changeKind.isPending || updateCustom.isPending;

  const onError = { onError: (cause: unknown) => setError(cause) };
  const saveView = (next: SalesTableView) => saveTable.mutate({ properties, view: next }, onError);
  const saveProperties = (next: SalesTableProperty[], nextView = view) =>
    saveTable.mutate({ properties: next, view: nextView }, onError);

  const addProperty = (name: string, type: PropertyType) =>
    saveProperties([
      ...properties,
      {
        id: newId('c'),
        name,
        type,
        ...(type === 'select' || type === 'multiSelect' ? { options: [] } : {}),
      },
    ]);
  const changeProperty = (property: SalesTableProperty) =>
    saveProperties(properties.map((item) => (item.id === property.id ? property : item)));
  const deleteProperty = (id: string) =>
    saveProperties(
      properties.filter((item) => item.id !== id),
      {
        order: view.order.filter((key) => key !== id),
        hidden: view.hidden.filter((key) => key !== id),
        sorts: view.sorts.filter((sort) => sort.key !== id),
        filters: view.filters.filter((filter) => filter.key !== id),
      },
    );
  const createOption = (property: SalesTableProperty, name: string): PropertyOption => {
    const option = { id: newId('o'), name };
    changeProperty({ ...property, options: [...(property.options ?? []), option] });
    return option;
  };

  const replaceField = (row: BoardLead, field: keyof SalesLeadFormValues, value: string) =>
    replace.mutate(
      {
        salesLeadId: row.id,
        toBody: (detail) => toReplaceRequest({ ...valuesFrom(detail), [field]: value }),
      },
      onError,
    );

  const saveCell = (row: BoardLead, column: TableColumn, value: CellValue) => {
    setError(null);
    if (!column.builtIn) {
      updateCustom.mutate({ salesLeadId: row.id, values: { [column.key]: value } }, onError);
      return;
    }
    const textValue = value === null ? '' : String(value);
    switch (column.key) {
      case TITLE_KEY:
        if (!textValue) {
          setError(new Error('회사명은 비울 수 없어요.'));
          return;
        }
        replaceField(row, 'companyName', textValue);
        return;
      case 'name':
      case 'title':
        replaceField(row, column.key, textValue);
        return;
      case 'category':
        replaceField(row, 'categoryOptionId', textValue);
        return;
      case 'manager':
        replaceField(row, 'managerUserId', textValue);
        return;
      case 'stage': {
        const stage = stages.find((option) => String(option.id) === textValue);
        if (stage) {
          move.mutate({ salesLeadId: row.id, stage: { id: stage.id, name: stage.name } }, onError);
        }
        return;
      }
      case 'kind':
        if (textValue === 'LEAD' || textValue === 'CUSTOMER') {
          changeKind.mutate({ salesLeadId: row.id, kind: textValue }, onError);
        }
    }
  };

  /** 기본 컬럼 중 값만 보이면 부족한 칸의 모양. 나머지는 타입대로 그린다. */
  const displayOf = (row: BoardLead, column: TableColumn): ReactNode => {
    switch (column.key) {
      case 'kind':
        return (
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-[11px] font-semibold',
              row.kind === 'CUSTOMER' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600',
            )}
          >
            {salesLeadKindLabel(row.kind)}
          </span>
        );
      case 'stage': {
        const days = daysBetween(row.stageEnteredDate, today);
        return (
          <span className="flex flex-col items-start gap-1">
            <SalesStageBadge stage={row.stage} stages={stages} />
            <span className="text-xs whitespace-nowrap text-gray-500">
              {days > 0 ? `${days}일째` : '오늘부터'}
            </span>
          </span>
        );
      }
      case 'category':
        return row.category ? <ClampText text={row.category.name} /> : undefined;
      case 'manager':
        return row.manager ? <ClampText text={row.manager.name} /> : undefined;
      case 'latestNote':
        return row.latestNote ? (
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-gray-500">
              {salesTimelineNoteTypeLabel(row.latestNote.type)} · {shortDate(row.latestNote.date)}
            </span>
            {row.latestNote.content ? <ClampText text={row.latestNote.content} /> : null}
          </span>
        ) : undefined;
      case 'scheduledNote': {
        const state = nextActionState(row, today);
        if (state === 'none' || !row.scheduledNote) return undefined;
        return (
          <span
            className={cn(
              'flex flex-col gap-0.5',
              state === 'overdue' && 'font-semibold text-red-600',
              state === 'today' && 'font-semibold text-orange-700',
            )}
          >
            <span className="text-xs">
              {shortDate(row.scheduledNote.date)}
              {state === 'overdue' ? ' · 지남' : state === 'today' ? ' · 오늘' : ''}
            </span>
            {row.scheduledNote.content ? <ClampText text={row.scheduledNote.content} /> : null}
          </span>
        );
      }
      case 'recordCount':
        return <span className="whitespace-nowrap">{formatCount(row.recordCount)}회</span>;
      case 'lastContactedDate':
        return row.lastContactedDate ? shortDate(row.lastContactedDate) : undefined;
      case 'contract': {
        const { contract } = row;
        if (!contract) return undefined;
        const amount =
          contract.amount == null
            ? '금액 없음'
            : `${formatCount(contract.amount)}원 ${contract.amountConfirmed ? '확정' : '예산'}`;
        return (
          <span className="flex flex-col gap-0.5">
            <ClampText text={contract.recruitmentTitle} />
            <span className="text-xs text-gray-500">
              {salesLeadDealStatusLabel(contract.status)} · {amount}
            </span>
          </span>
        );
      }
      case 'memberLinked':
        return row.memberLinked ? '연결' : undefined;
      default:
        return undefined;
    }
  };

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <ViewControls
          columns={columns}
          view={view}
          onViewChange={saveView}
          onAddProperty={addProperty}
        />
        <span className="ml-auto text-xs text-gray-500">
          {saving ? '저장 중 · ' : ''}
          {rows.length === leads.length ? `${rows.length}건` : `${rows.length} / ${leads.length}건`}
        </span>
      </div>
      {error ? (
        <Callout tone="error" className="mb-2">
          <span className="flex items-center gap-2">
            {serverErrorMessage(error) ??
              (error instanceof Error ? error.message : '저장하지 못했습니다.')}
            <button
              type="button"
              onClick={() => setError(null)}
              className="ml-auto text-xs underline"
            >
              닫기
            </button>
          </span>
        </Callout>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-max min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              {shownColumns.map((column, index) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'px-3 py-2 text-left whitespace-nowrap',
                    index === 0 && cn(STICKY_CELL, 'bg-gray-50'),
                  )}
                >
                  <ColumnMenu
                    column={column}
                    property={properties.find((item) => item.id === column.key)}
                    onSort={(direction) =>
                      saveView({ ...view, sorts: [{ key: column.key, direction }] })
                    }
                    onFilter={() =>
                      saveView({
                        ...view,
                        filters: [
                          ...view.filters,
                          {
                            id: newId('f'),
                            key: column.key,
                            operator: operatorsOf(column.type)[0],
                          },
                        ],
                      })
                    }
                    onHide={() => saveView({ ...view, hidden: [...view.hidden, column.key] })}
                    onChangeProperty={changeProperty}
                    onDeleteProperty={() =>
                      setDeletingProperty(properties.find((item) => item.id === column.key) ?? null)
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={shownColumns.length} className="px-4 py-10 text-center text-gray-400">
                  조건에 맞는 리드·고객사가 없습니다.
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr
                key={row.id}
                className="group border-b border-gray-100 align-top hover:bg-gray-50"
              >
                {shownColumns.map((column, index) => {
                  const isTitle = column.key === TITLE_KEY;
                  const cell = (
                    <Cell
                      column={column}
                      row={row}
                      display={isTitle ? undefined : displayOf(row, column)}
                      onSave={(value) => saveCell(row, column, value)}
                      onCreateOption={
                        column.builtIn
                          ? undefined
                          : (name) => {
                              const property = properties.find((item) => item.id === column.key);
                              return property
                                ? createOption(property, name)
                                : { id: newId('o'), name };
                            }
                      }
                    />
                  );
                  return (
                    <td
                      key={column.key}
                      className={cn(
                        'px-3 py-2 text-gray-900',
                        index === 0 && cn(STICKY_CELL, 'bg-white group-hover:bg-gray-50'),
                      )}
                    >
                      <div className={widthOf(column)}>
                        {index === 0 ? (
                          <div className="flex items-start gap-1">
                            <div className="min-w-0 flex-1 font-medium">{cell}</div>
                            <RowActions
                              onOpen={() => onOpen(row.id)}
                              onDelete={() => setDeletingRow(row)}
                            />
                          </div>
                        ) : (
                          cell
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <NewRow
          pending={create.isPending}
          onCreate={(companyName, name, done) =>
            create.mutate(
              { companyName, name, kind: 'LEAD', additionalContacts: [] },
              { onSuccess: done, onError: (cause) => setError(cause) },
            )
          }
        />
      </div>

      <ConfirmDelete
        open={deletingRow !== null}
        targetName={deletingRow ? salesLeadDisplayName(deletingRow) : ''}
        description="오공고 회원 연결도 함께 끊깁니다."
        isDeleting={remove.isPending}
        errorMessage={remove.isError ? serverErrorMessage(remove.error) : undefined}
        onConfirm={() =>
          deletingRow && remove.mutate(deletingRow.id, { onSuccess: () => setDeletingRow(null) })
        }
        onClose={() => {
          remove.reset();
          setDeletingRow(null);
        }}
      />
      <ConfirmDelete
        open={deletingProperty !== null}
        targetName={deletingProperty ? `${deletingProperty.name} 컬럼` : ''}
        description="모든 행에서 이 컬럼의 값이 보이지 않게 됩니다."
        onConfirm={() => {
          if (deletingProperty) deleteProperty(deletingProperty.id);
          setDeletingProperty(null);
        }}
        onClose={() => setDeletingProperty(null)}
      />
    </>
  );
}

/** 고정 첫 열. 뒤로 지나가는 칸이 비치지 않게 배경을 채운다(`DataTable` 과 같다). */
const STICKY_CELL = 'sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-gray-200)]';

/** 칸 폭. 긴 글은 이 폭 안에서 두 줄로 자른다. */
function widthOf(column: TableColumn): string {
  if (column.key === TITLE_KEY) return 'w-60';
  if (['latestNote', 'scheduledNote', 'contract'].includes(column.key)) return 'w-64';
  switch (column.type) {
    case 'checkbox':
      return 'w-20';
    case 'number':
    case 'date':
      return 'w-28';
    case 'text':
    case 'url':
    case 'multiSelect':
      return 'w-44';
    default:
      return 'w-32';
  }
}

/** 회사명 칸에 마우스를 올리면 보이는 열기·삭제. 노션의 `열기` 처럼 상세 모달을 띄운다. */
function RowActions({ onOpen, onDelete }: { onOpen: () => void; onDelete: () => void }) {
  return (
    <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <button
        type="button"
        onClick={onOpen}
        className="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-600 hover:bg-gray-100"
      >
        열기
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-red-600 hover:bg-red-50"
      >
        삭제
      </button>
    </span>
  );
}

/** 맨 아래 새 행. 서버가 회사명과 이름을 함께 받아야 행을 만들어서 둘을 적고 Enter 를 누른다. 구분은 리드다. */
function NewRow({
  pending,
  onCreate,
}: {
  pending: boolean;
  onCreate: (companyName: string, name: string, done: () => void) => void;
}) {
  const [open, setOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [name, setName] = useState('');
  const reset = () => {
    setCompanyName('');
    setName('');
  };
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="sticky left-0 w-full px-3 py-2 text-left text-[13px] text-gray-500 hover:bg-gray-50"
      >
        + 새로 만들기
      </button>
    );
  }
  const ready = companyName.trim() !== '' && name.trim() !== '';
  const submit = () => {
    if (ready && !pending) onCreate(companyName.trim(), name.trim(), reset);
  };
  const input =
    'h-8 w-48 rounded-md border border-gray-300 px-2 text-[13px] outline-none focus:border-blue-500';
  return (
    <form
      className="sticky left-0 flex items-center gap-2 px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          reset();
          setOpen(false);
        }
      }}
    >
      <input
        autoFocus
        aria-label="회사명"
        placeholder="회사명"
        maxLength={150}
        value={companyName}
        onChange={(event) => setCompanyName(event.target.value)}
        className={input}
      />
      <input
        aria-label="이름"
        placeholder="이름"
        maxLength={50}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={input}
      />
      <Button type="submit" size="sm" disabled={!ready || pending}>
        {pending ? '추가 중' : '추가'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => {
          reset();
          setOpen(false);
        }}
      >
        닫기
      </Button>
    </form>
  );
}
