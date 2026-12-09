import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { Callout, ConfirmDelete, cn } from '@ogonggo/ui';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import {
  isHidden,
  operatorsOf,
  setHidden,
  type TableColumn,
} from '@/entities/sales-table/model/table';
import {
  newId,
  type PropertyOption,
  type SalesTableProperty,
} from '@/entities/sales-table/model/types';
import type { CellValue } from '@/entities/sales-table/model/value';
import { AddPropertyForm } from '@/entities/sales-table/ui/AddPropertyForm';
import { PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { MenuButton, Popover } from '@/shared/ui/Popover';
import { ColumnMenu } from './ColumnMenu';
import { ViewControls } from './ViewControls';

/** 컬럼 폭(px)의 가장 작은 값. 끌어서 이보다 좁히지 않는다. */
const MIN_WIDTH = 80;

/** 기본 폭(px). 컬럼이 정한 폭, 제목 칸, 타입 순으로 본다. 끌어서 바꾸면 뷰의 `widths` 에 남는다. */
function defaultWidth<Row>(column: TableColumn<Row>, titleKey: string): number {
  if (column.width) return column.width;
  if (column.key === titleKey) return 240;
  switch (column.type) {
    case 'CHECKBOX':
      return 96;
    case 'NUMBER':
    case 'DATE':
      return 120;
    case 'SELECT':
      return 150;
    default:
      return 200;
  }
}

/**
 * 고정 첫 열(행 이름). 뒤로 지나가는 칸이 비치지 않게 배경을 채우고, 옆으로 넘겨도 고정 칸인 것이 보이게 오른쪽에 굵은 선을
 * 긋는다(2026-12-08 사용자). 선은 그림자로 그린다 — 칸 테두리는 고정 칸을 따라 움직이지 않을 수 있다.
 */
const STICKY = 'sticky left-9 z-10 shadow-[inset_-2px_0_0_var(--color-gray-400)]';
/** 맨 왼쪽 고르기 칸. 제목 열과 함께 고정한다. 폭은 `left-9`(36px)와 같아야 한다. */
const SELECT_WIDTH = 36;
const SELECT_CELL = 'sticky left-0 z-10 border-b border-gray-200 p-0 align-top';
/** 칸 사이 세로선과 줄 아래 가로선(노션 표의 옅은 선). */
const GRID = 'border-r border-b border-gray-200';

type OptionCreator = (name: string) => Promise<PropertyOption> | PropertyOption;

export interface PropertyTableProps<Row extends { id: number }, Column extends TableColumn<Row>> {
  /** 뷰(필터·정렬)를 건 행. 부르는 쪽이 `applyView` 로 걸어 넘긴다 — 같은 결과를 대시보드 같은 데서도 쓴다. */
  rows: Row[];
  /** 뷰를 걸기 전 행 수. */
  totalCount: number;
  /** 뷰 순서대로 놓인 모든 컬럼(숨긴 것 포함). */
  columns: Column[];
  editor: TableDocumentEditor;
  /** 늘 맨 앞에 고정되고 숨길 수 없는 행 이름 칸. */
  titleKey: string;
  /** 정렬이 없을 때의 순서. 정렬 창에 적는다. */
  defaultOrderHint: string;
  saving: boolean;
  error: unknown;
  onClearError: () => void;
  emptyText: string;
  /** 고르기 칸·삭제 확인에 적을 행 이름. */
  rowLabel: (row: Row) => string;
  /** 타입대로 그리는 모양 대신 그릴 것. `undefined` 면 타입대로 그린다. */
  display: (row: Row, column: Column) => ReactNode;
  /** 칸 편집기 대신 통째로 그릴 칸(누르면 모달이 뜨는 칸 등). `undefined` 면 칸 편집기다. */
  renderCell?: (row: Row, column: Column) => ReactNode;
  onSaveCell: (row: Row, column: Column, value: CellValue) => void;
  /** 선택 창의 `만들기`. 만들 수 없는 컬럼이면 `undefined`. */
  optionCreator: (column: Column) => OptionCreator | undefined;
  /** 기본 컬럼 메뉴 위에 둘 설정(선택지 편집 등). 없으면 `undefined`. */
  columnSettings?: (column: Column) => ReactNode;
  /** 제목 칸의 `열기`. 없으면 `⋯` 메뉴에 삭제만 있다. */
  onOpen?: (row: Row) => void;
  deletion: {
    /** 삭제 확인의 대상 이름(`리드·고객사 3건`). */
    noun: string;
    /** 지우면 함께 일어나는 일. 없으면 적지 않는다. */
    note?: string;
    /** 한 번에 지울 수 있는 행 수(서버 한도). */
    max: number;
    /** 지우지 않는 행(매출 표의 광고 신청 계약). 행 메뉴에 삭제가 없고 여러 행 지우기에서 빠진다. 없으면 모두 지운다. */
    keep?: (row: Row) => boolean;
    /** 여러 행 지우기에서 빠진 행이 있을 때 확인 창에 적을 문구. */
    keptNote?: (count: number) => string;
    one: (row: Row) => Promise<unknown>;
    many: (rows: Row[]) => Promise<unknown>;
  };
  /** 표 아래 새 행 칸. 표 폭을 받는다. */
  footer: (width: number) => ReactNode;
}

/**
 * 노션식 편집 표(2026-12-08 사용자 요청으로 세일즈 보드 목록 보기에 처음 만들고, 매출 표가 함께 쓴다).
 *
 * - 노션처럼 칸 사이에 옅은 세로선을 긋고, 칸 어디를 눌러도 고친다. 머리 오른쪽 끝을 끌어 폭을 바꾸고, 머리 끝 `+` 로 속성
 *   (컬럼)을 더한다. 제목 칸에 마우스를 올리면 `열기`·`⋯`(삭제)가 뜬다. 맨 왼쪽 체크박스로 여러 행을 골라 함께 지운다.
 * - 읽기만 하는 칸(계산되는 기본 컬럼, 행마다 읽기만 하는 칸)은 옅은 회색이다.
 * - 사용자 컬럼 정의와 뷰(순서·숨김·정렬·필터·폭)는 표 문서 하나로 저장되어 팀 모두에게 같게 보인다(`editor`).
 *
 * 행이 무엇인지, 칸을 어떻게 저장하는지, 새 행을 어떻게 만드는지는 부르는 쪽이 정한다.
 */
export function PropertyTable<Row extends { id: number }, Column extends TableColumn<Row>>({
  rows,
  totalCount,
  columns,
  editor,
  titleKey,
  defaultOrderHint,
  saving,
  error,
  onClearError,
  emptyText,
  rowLabel,
  display,
  renderCell,
  onSaveCell,
  optionCreator,
  columnSettings,
  onOpen,
  deletion,
  footer,
}: PropertyTableProps<Row, Column>) {
  const { table, saveView } = editor;
  const { properties, view } = table;
  // 고른 행. 필터로 안 보이게 된 행은 고른 것으로 치지 않는다(`picked`).
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [deletingRow, setDeletingRow] = useState<Row | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>(null);
  const [deletingProperty, setDeletingProperty] = useState<SalesTableProperty | null>(null);
  // 끄는 동안의 폭. 놓을 때 뷰에 저장한다.
  const [dragWidth, setDragWidth] = useState<{ key: string; width: number } | null>(null);

  const shownColumns = columns.filter((column) => !isHidden(view, column));
  const widthOf = (column: Column) =>
    dragWidth?.key === column.key
      ? dragWidth.width
      : (view.widths?.[column.key] ?? defaultWidth(column, titleKey));

  const startResize = (column: Column, event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = widthOf(column);
    let width = startWidth;
    const onMove = (moveEvent: MouseEvent) => {
      width = Math.max(MIN_WIDTH, Math.round(startWidth + moveEvent.clientX - startX));
      setDragWidth({ key: column.key, width });
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      setDragWidth(null);
      if (width !== startWidth) {
        saveView({ ...view, widths: { ...view.widths, [column.key]: width } });
      }
    };
    document.body.style.cursor = 'col-resize';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const runDelete = (action: () => Promise<unknown>, done: () => void) => {
    setDeletePending(true);
    setDeleteError(null);
    action()
      .then(done, (cause: unknown) => setDeleteError(cause))
      .finally(() => setDeletePending(false));
  };
  const closeDelete = () => {
    setDeleteError(null);
    setConfirmingBulk(false);
    setDeletingRow(null);
  };
  const deleteErrorMessage = deleteError ? serverErrorMessage(deleteError) : undefined;

  const tableWidth =
    shownColumns.reduce((sum, column) => sum + widthOf(column), 0) + 40 + SELECT_WIDTH;
  const picked = rows.filter((row) => selected.has(row.id));
  const allPicked = rows.length > 0 && picked.length === rows.length;
  const removable = picked.filter((row) => !deletion.keep?.(row));
  const keptCount = picked.length - removable.length;
  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const togglePage = () => setSelected(allPicked ? new Set() : new Set(rows.map((row) => row.id)));

  return (
    <>
      <ViewControls
        columns={columns}
        titleKey={titleKey}
        defaultOrderHint={defaultOrderHint}
        view={view}
        onViewChange={saveView}
        summary={
          <>
            {rows.length === totalCount ? `${rows.length}건` : `${rows.length} / ${totalCount}건`}
            {saving ? ' · 저장 중' : ''}
          </>
        }
      />
      {error ? (
        <Callout tone="error" className="mb-2">
          <span className="flex items-center gap-2">
            {serverErrorMessage(error) ??
              (error instanceof Error ? error.message : '저장하지 못했습니다.')}
            <button type="button" onClick={onClearError} className="ml-auto text-xs underline">
              닫기
            </button>
          </span>
        </Callout>
      ) : null}

      {picked.length > 0 ? (
        <div className="mb-1 flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-sm">
          <span className="font-semibold text-blue-700">{picked.length}개 선택됨</span>
          <button
            type="button"
            onClick={() => setConfirmingBulk(true)}
            disabled={removable.length === 0 || removable.length > deletion.max}
            className="rounded px-2 py-0.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            삭제
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="rounded px-2 py-0.5 text-gray-600 hover:bg-white"
          >
            선택 해제
          </button>
          {removable.length > deletion.max ? (
            <span className="text-xs text-gray-500">
              한 번에 {deletion.max}건까지 지울 수 있어요.
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-x-auto pb-2">
        <table
          className="table-fixed border-separate border-spacing-0 text-sm"
          style={{ width: tableWidth }}
        >
          <colgroup>
            <col style={{ width: SELECT_WIDTH }} />
            {shownColumns.map((column) => (
              <col key={column.key} style={{ width: widthOf(column) }} />
            ))}
            <col style={{ width: 40 }} />
          </colgroup>
          <thead>
            <tr className="group">
              <th scope="col" className={cn(SELECT_CELL, 'border-t bg-white')}>
                <SelectBox
                  label="보이는 행 모두 고르기"
                  checked={allPicked}
                  indeterminate={picked.length > 0 && !allPicked}
                  onChange={togglePage}
                />
              </th>
              {shownColumns.map((column, index) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'relative border-t border-gray-200 p-0 text-left',
                    GRID,
                    column.editable ? 'bg-white' : 'bg-gray-50',
                    index === 0 && cn(STICKY, 'bg-white'),
                  )}
                >
                  <ColumnMenu
                    column={column}
                    isTitle={column.key === titleKey}
                    property={properties.find((item) => item.id === column.key)}
                    settings={columnSettings?.(column)}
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
                    onHide={() => saveView(setHidden(view, column, true))}
                    onChangeProperty={editor.changeProperty}
                    onDeleteProperty={() =>
                      setDeletingProperty(properties.find((item) => item.id === column.key) ?? null)
                    }
                  />
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`${column.name} 폭 바꾸기`}
                    onMouseDown={(event) => startResize(column, event)}
                    className="absolute top-0 -right-[3px] z-20 h-full w-[5px] cursor-col-resize hover:bg-blue-300"
                  />
                </th>
              ))}
              <th scope="col" className="border-t border-b border-gray-200 p-0">
                <AddPropertyButton
                  onAdd={(name, type) => {
                    editor.addProperty(name, type);
                  }}
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={shownColumns.length + 2}
                  className="border-b border-gray-200 px-3 py-8 text-center text-gray-400"
                >
                  {emptyText}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr key={row.id} className="group align-top">
                <td
                  className={cn(
                    SELECT_CELL,
                    selected.has(row.id) ? 'bg-blue-50' : 'bg-white group-hover:bg-gray-50',
                  )}
                >
                  <SelectBox
                    label={`${rowLabel(row)} 고르기`}
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </td>
                {shownColumns.map((column, index) => {
                  const editable = column.editable && !column.readOnly?.(row);
                  const custom = renderCell?.(row, column);
                  return (
                    <td
                      key={column.key}
                      className={cn(
                        'p-0 text-gray-900',
                        GRID,
                        editable ? 'bg-white group-hover:bg-gray-50' : 'bg-gray-50',
                        index === 0 && STICKY,
                      )}
                    >
                      <div className={cn(index === 0 && 'relative')}>
                        {custom !== undefined ? (
                          custom
                        ) : (
                          <PropertyCell
                            column={editable === column.editable ? column : { ...column, editable }}
                            value={column.value(row)}
                            display={
                              column.key === titleKey ? (
                                // 행 이름이라 값 칸과 갈리게 굵고 진하게 쓴다(2026-12-08 사용자).
                                <span className="line-clamp-2 font-semibold break-words text-gray-900">
                                  {String(column.value(row) ?? '')}
                                </span>
                              ) : (
                                display(row, column)
                              )
                            }
                            onSave={(value) => onSaveCell(row, column, value)}
                            onCreateOption={optionCreator(column)}
                          />
                        )}
                        {index === 0 ? (
                          <RowActions
                            onOpen={onOpen ? () => onOpen(row) : undefined}
                            onDelete={deletion.keep?.(row) ? undefined : () => setDeletingRow(row)}
                          />
                        ) : null}
                      </div>
                    </td>
                  );
                })}
                <td className="border-b border-gray-200" />
              </tr>
            ))}
          </tbody>
        </table>
        {footer(tableWidth)}
      </div>

      <ConfirmDelete
        open={confirmingBulk}
        targetName={`${deletion.noun} ${removable.length}건`}
        description={
          <ul className="list-disc pl-5 text-sm text-gray-700">
            {removable.slice(0, 10).map((row) => (
              <li key={row.id}>{rowLabel(row)}</li>
            ))}
            {removable.length > 10 ? <li>외 {removable.length - 10}건</li> : null}
            {keptCount > 0 && deletion.keptNote ? <li>{deletion.keptNote(keptCount)}</li> : null}
            {deletion.note ? <li>{deletion.note}</li> : null}
          </ul>
        }
        isDeleting={deletePending}
        errorMessage={deleteErrorMessage}
        onConfirm={() =>
          runDelete(
            () => deletion.many(removable),
            () => {
              setSelected(new Set());
              setConfirmingBulk(false);
            },
          )
        }
        onClose={closeDelete}
      />
      <ConfirmDelete
        open={deletingRow !== null}
        targetName={deletingRow ? rowLabel(deletingRow) : ''}
        description={deletion.note}
        isDeleting={deletePending}
        errorMessage={deleteErrorMessage}
        onConfirm={() => {
          const row = deletingRow;
          if (row)
            runDelete(
              () => deletion.one(row),
              () => setDeletingRow(null),
            );
        }}
        onClose={closeDelete}
      />
      <ConfirmDelete
        open={deletingProperty !== null}
        targetName={deletingProperty ? `${deletingProperty.name} 속성` : ''}
        description="모든 행과 상세에서 이 속성의 값이 보이지 않게 됩니다."
        onConfirm={() => {
          if (deletingProperty) editor.deleteProperty(deletingProperty.id);
          setDeletingProperty(null);
        }}
        onClose={() => setDeletingProperty(null)}
      />
    </>
  );
}

/**
 * 고르기 체크박스. 마우스를 올려야 보이면 찾기 어려워(2026-12-08 사용자) 늘 보인다. 머리 칸은 일부만 골랐을 때 가운데
 * 줄(indeterminate)로 보인다.
 */
function SelectBox({
  label,
  checked,
  indeterminate = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="flex h-[34px] w-full cursor-pointer items-center justify-center">
      <input
        ref={box}
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={onChange}
        className="size-4 cursor-pointer accent-blue-600"
      />
    </label>
  );
}

/** 머리 끝의 `+`. 노션처럼 누르면 새 속성의 이름·타입 창이 뜬다. */
function AddPropertyButton({
  onAdd,
}: {
  onAdd: (name: string, type: SalesTableProperty['type']) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label="속성 추가"
        onClick={() => setOpen((current) => !current)}
        className="flex h-[34px] w-full items-center justify-center text-base text-gray-400 hover:bg-gray-100"
      >
        +
      </button>
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)}>
          <AddPropertyForm
            onAdd={(name, type) => {
              onAdd(name, type);
              setOpen(false);
            }}
          />
        </Popover>
      ) : null}
    </>
  );
}

/** 제목 칸에 마우스를 올리면 오른쪽에 뜨는 `열기`·`⋯`. 노션처럼 `열기` 는 상세(모달)를 띄운다. */
function RowActions({ onOpen, onDelete }: { onOpen?: () => void; onDelete?: () => void }) {
  const [menu, setMenu] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  if (!onOpen && !onDelete) return null;
  return (
    <span
      className={cn(
        'absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100',
        menu && 'opacity-100',
      )}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="h-6 rounded border border-gray-200 bg-white px-1.5 text-[11px] font-medium text-gray-600 shadow-sm hover:bg-gray-100"
        >
          열기
        </button>
      ) : null}
      <button
        ref={anchor}
        type="button"
        aria-label="행 메뉴"
        onClick={() => setMenu((current) => !current)}
        className="h-6 rounded border border-gray-200 bg-white px-1.5 text-[11px] text-gray-600 shadow-sm hover:bg-gray-100"
      >
        ⋯
      </button>
      {menu ? (
        <Popover anchor={anchor} onClose={() => setMenu(false)} className="w-36 p-1">
          {onOpen ? (
            <MenuButton
              onClick={() => {
                setMenu(false);
                onOpen();
              }}
            >
              열기
            </MenuButton>
          ) : null}
          {onDelete ? (
            <MenuButton
              tone="danger"
              onClick={() => {
                setMenu(false);
                onDelete();
              }}
            >
              삭제
            </MenuButton>
          ) : null}
        </Popover>
      ) : null}
    </span>
  );
}
