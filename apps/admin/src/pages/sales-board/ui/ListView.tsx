import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { Button, Callout, ConfirmDelete, cn } from '@ogonggo/ui';
import {
  useChangeSalesLeadKindById,
  useCreateSalesLead,
  useDeleteSalesLead,
  useDeleteSalesLeads,
  MAX_SALES_LEADS_PER_DELETE,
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
import { useCreateSalesOption } from '@/entities/sales-option/api/useSalesOptionMutations';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import {
  useSalesTableEditor,
  useUpdateCustomFields,
} from '@/entities/sales-table/api/useSalesTable';
import {
  newId,
  type PropertyOption,
  type SalesTableProperty,
} from '@/entities/sales-table/model/types';
import type { CellValue } from '@/entities/sales-table/model/value';
import { AddPropertyForm } from '@/entities/sales-table/ui/AddPropertyForm';
import { PropertyCell } from '@/entities/sales-table/ui/PropertyCell';
import { salesTimelineNoteTypeLabel } from '@/entities/sales-timeline/model/labels';
import { toReplaceRequest, valuesFrom, type SalesLeadFormValues } from '@/features/sales-lead-form';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { MenuButton, Popover } from '@/shared/ui/Popover';
import { type BoardLead, daysBetween, nextActionState, shortDate } from '../model/board';
import {
  TITLE_KEY,
  applyView,
  builtInColumns,
  customColumns,
  operatorsOf,
  orderColumns,
  type TableColumn,
} from '../model/table';
import { ColumnMenu } from './table/ColumnMenu';
import { NotesModal } from './table/NotesModal';
import { ViewControls } from './table/ViewControls';

/** 컬럼 폭(px)의 가장 작은 값. 끌어서 이보다 좁히지 않는다. */
const MIN_WIDTH = 80;

/** 타입별 기본 폭(px). 끌어서 바꾸면 뷰의 `widths` 에 남는다. */
function defaultWidth(column: TableColumn): number {
  if (column.key === TITLE_KEY) return 240;
  if (['latestNote', 'scheduledNote', 'contract'].includes(column.key)) return 240;
  switch (column.type) {
    case 'checkbox':
      return 96;
    case 'number':
    case 'date':
      return 120;
    case 'select':
      return 150;
    default:
      return 200;
  }
}

/**
 * 고정 첫 열(회사명). 뒤로 지나가는 칸이 비치지 않게 배경을 채우고, 옆으로 넘겨도 고정 칸인 것이 보이게 오른쪽에 굵은 선을
 * 긋는다(2026-12-08 사용자). 선은 그림자로 그린다 — 칸 테두리는 고정 칸을 따라 움직이지 않을 수 있다.
 */
const STICKY = 'sticky left-9 z-10 shadow-[inset_-2px_0_0_var(--color-gray-400)]';
/** 맨 왼쪽 고르기 칸. 회사명 열과 함께 고정한다. 폭은 `left-9`(36px)와 같아야 한다. */
const SELECT_WIDTH = 36;
const SELECT_CELL = 'sticky left-0 z-10 border-b border-gray-200 p-0 align-top';
/** 칸 사이 세로선과 줄 아래 가로선(노션 표의 옅은 선). */
const GRID = 'border-r border-b border-gray-200';

/**
 * 목록 보기(노션식 표, 2026-12-08 사용자 요청). 칸반과 같은 보드 카드를 표로 보고 그 자리에서 고친다.
 *
 * - 노션처럼 칸 사이에 옅은 세로선을 긋고, 칸 어디를 눌러도 고친다. 머리 오른쪽 끝을 끌어 폭을 바꾸고, 머리 끝 `+` 로 속성
 *   (컬럼)을 더한다. 회사명 칸에 마우스를 올리면 `열기`(상세 모달)와 `⋯`(삭제)가 뜬다. 맨 아래 `+ 새로 만들기` 로 행을 더한다.
 * - 기본 컬럼 중 회사명·이름·직함·카테고리·담당자는 리드 수정(PUT, 상세를 새로 읽어 그 칸만 바꿈), 단계는 보드의 칸 옮기기,
 *   구분은 구분 바꾸기로 저장한다. 단계·카테고리 선택 창에서 새 이름을 적으면 세일즈 옵션을 만들어 바로 고른다. 최근 상황·
 *   다음 예정은 누르면 타임라인 모달이 떠 메모를 고친다. 그 밖에 메모·계약에서 계산되는 칸은 읽기만 하고 옅은 회색으로 둔다.
 * - 사용자 컬럼 값은 행마다 JSON(`customFields`)이고, 컬럼 정의와 뷰(순서·숨김·정렬·필터·폭)는 표 문서 하나로 저장되어 팀
 *   모두에게 같게 보인다. 상세 모달의 속성 줄도 같은 값이다.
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
  const [error, setError] = useState<unknown>(null);
  const editor = useSalesTableEditor(setError);
  const { table } = editor;
  const stages = useSalesOptions('STAGE').data ?? [];
  const categories = useSalesOptions('CATEGORY').data ?? [];
  const { data: managers } = useSalesManagerOptions();
  const updateCustom = useUpdateCustomFields();
  const replace = useReplaceSalesLeadFromDetail();
  const move = useMoveSalesBoardCard();
  const changeKind = useChangeSalesLeadKindById();
  const createLead = useCreateSalesLead();
  const createOption = useCreateSalesOption();
  const remove = useDeleteSalesLead();
  const removeMany = useDeleteSalesLeads();
  // 고른 행. 필터로 안 보이게 된 행은 고른 것으로 치지 않는다(`picked`).
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [deletingRow, setDeletingRow] = useState<BoardLead | null>(null);
  const [notesRow, setNotesRow] = useState<BoardLead | null>(null);
  const [deletingProperty, setDeletingProperty] = useState<SalesTableProperty | null>(null);
  // 끄는 동안의 폭. 놓을 때 뷰에 저장한다.
  const [dragWidth, setDragWidth] = useState<{ key: string; width: number } | null>(null);
  // 선택 창에서 방금 만든 단계. 옵션 목록이 다시 읽히기 전에 고르면 이름을 여기서 찾는다.
  const createdStages = useRef(new Map<string, string>());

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
    replace.isPending ||
    move.isPending ||
    changeKind.isPending ||
    updateCustom.isPending ||
    createOption.isPending;
  const widthOf = (column: TableColumn) =>
    dragWidth?.key === column.key
      ? dragWidth.width
      : (view.widths?.[column.key] ?? defaultWidth(column));

  const onError = { onError: (cause: unknown) => setError(cause) };
  const saveView = editor.saveView;

  const startResize = (column: TableColumn, event: ReactMouseEvent) => {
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
        const name =
          stages.find((option) => String(option.id) === textValue)?.name ??
          createdStages.current.get(textValue);
        if (name)
          move.mutate({ salesLeadId: row.id, stage: { id: Number(textValue), name } }, onError);
        return;
      }
      case 'kind':
        if (textValue === 'LEAD' || textValue === 'CUSTOMER') {
          changeKind.mutate({ salesLeadId: row.id, kind: textValue }, onError);
        }
    }
  };

  /**
   * 선택 창의 `만들기`. 사용자 컬럼은 표 문서에 선택지를 더하고, 단계·카테고리는 세일즈 옵션을 서버에 만든다. 구분·담당자는
   * 정해진 값이라 만들지 않는다.
   */
  const optionCreator = (
    column: TableColumn,
  ): ((name: string) => Promise<PropertyOption> | PropertyOption) | undefined => {
    if (!column.builtIn) return (name) => editor.createOption(column.key, name);
    if (column.key !== 'stage' && column.key !== 'category') return undefined;
    const kind = column.key === 'stage' ? 'STAGE' : 'CATEGORY';
    return async (name) => {
      const created = await createOption.mutateAsync({ kind, name });
      if (!created) throw new Error('옵션을 만들지 못했습니다.');
      const id = String(created.id);
      if (kind === 'STAGE') createdStages.current.set(id, created.name);
      return { id, name: created.name };
    };
  };

  /** 기본 컬럼 중 값만 보이면 부족한 칸의 모양. 나머지는 타입대로 그린다. */
  const displayOf = (row: BoardLead, column: TableColumn): ReactNode => {
    switch (column.key) {
      case 'kind':
        return (
          <span
            className={cn(
              'rounded-[3px] px-1.5 text-[13px] leading-5',
              row.kind === 'CUSTOMER'
                ? 'bg-blue-100 text-blue-800'
                : 'bg-gray-200/70 text-gray-800',
            )}
          >
            {salesLeadKindLabel(row.kind)}
          </span>
        );
      case 'stage': {
        const days = daysBetween(row.stageEnteredDate, today);
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            <SalesStageBadge stage={row.stage} stages={stages} />
            <span className="text-xs whitespace-nowrap text-gray-400">
              {days > 0 ? `${days}일째` : '오늘부터'}
            </span>
          </span>
        );
      }
      case 'category':
        return row.category ? <ClampText text={row.category.name} /> : null;
      case 'manager':
        return row.manager ? <ClampText text={row.manager.name} /> : null;
      case 'latestNote':
        return row.latestNote ? (
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-gray-400">
              {salesTimelineNoteTypeLabel(row.latestNote.type)} · {shortDate(row.latestNote.date)}
            </span>
            {row.latestNote.content ? <ClampText text={row.latestNote.content} /> : null}
          </span>
        ) : null;
      case 'scheduledNote': {
        const state = nextActionState(row, today);
        if (state === 'none' || !row.scheduledNote) return null;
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
        return (
          <span className="block text-right whitespace-nowrap">
            {formatCount(row.recordCount)}회
          </span>
        );
      case 'lastContactedDate':
        return row.lastContactedDate ? shortDate(row.lastContactedDate) : null;
      case 'contract': {
        const { contract } = row;
        if (!contract) return null;
        const amount =
          contract.amount == null
            ? '금액 없음'
            : `${formatCount(contract.amount)}원 ${contract.amountConfirmed ? '확정' : '예산'}`;
        return (
          <span className="flex flex-col gap-0.5">
            <ClampText text={contract.recruitmentTitle} />
            <span className="text-xs text-gray-400">
              {salesLeadDealStatusLabel(contract.status)} · {amount}
            </span>
          </span>
        );
      }
      case 'memberLinked':
        return row.memberLinked ? '연결' : null;
      default:
        return undefined;
    }
  };

  const tableWidth =
    shownColumns.reduce((sum, column) => sum + widthOf(column), 0) + 40 + SELECT_WIDTH;
  const picked = rows.filter((row) => selected.has(row.id));
  const allPicked = rows.length > 0 && picked.length === rows.length;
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
        view={view}
        onViewChange={saveView}
        summary={
          <>
            {rows.length === leads.length
              ? `${rows.length}건`
              : `${rows.length} / ${leads.length}건`}
            {saving ? ' · 저장 중' : ''}
          </>
        }
      />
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

      {picked.length > 0 ? (
        <div className="mb-1 flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-sm">
          <span className="font-semibold text-blue-700">{picked.length}개 선택됨</span>
          <button
            type="button"
            onClick={() => setConfirmingBulk(true)}
            disabled={picked.length > MAX_SALES_LEADS_PER_DELETE}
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
          {picked.length > MAX_SALES_LEADS_PER_DELETE ? (
            <span className="text-xs text-gray-500">
              한 번에 {MAX_SALES_LEADS_PER_DELETE}건까지 지울 수 있어요.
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
                  visible={picked.length > 0}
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
                  조건에 맞는 리드·고객사가 없습니다.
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
                    label={`${salesLeadDisplayName(row)} 고르기`}
                    checked={selected.has(row.id)}
                    visible={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </td>
                {shownColumns.map((column, index) => (
                  <td
                    key={column.key}
                    className={cn(
                      'p-0 text-gray-900',
                      GRID,
                      column.editable ? 'bg-white group-hover:bg-gray-50' : 'bg-gray-50',
                      index === 0 && STICKY,
                    )}
                  >
                    <div className={cn(index === 0 && 'relative')}>
                      {column.opensNotes ? (
                        <button
                          type="button"
                          title="눌러서 타임라인 메모 고치기"
                          onClick={() => setNotesRow(row)}
                          className="block min-h-[34px] w-full px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
                        >
                          {displayOf(row, column)}
                        </button>
                      ) : (
                        <PropertyCell
                          column={column}
                          value={column.value(row)}
                          display={
                            column.key === TITLE_KEY ? (
                              // 행 이름이라 값 칸과 갈리게 굵고 진하게 쓴다(2026-12-08 사용자).
                              <span className="line-clamp-2 font-semibold break-words text-gray-900">
                                {row.companyName}
                              </span>
                            ) : (
                              displayOf(row, column)
                            )
                          }
                          onSave={(value) => saveCell(row, column, value)}
                          onCreateOption={optionCreator(column)}
                        />
                      )}
                      {index === 0 ? (
                        <RowActions
                          onOpen={() => onOpen(row.id)}
                          onDelete={() => setDeletingRow(row)}
                        />
                      ) : null}
                    </div>
                  </td>
                ))}
                <td className="border-b border-gray-200" />
              </tr>
            ))}
          </tbody>
        </table>
        <NewRow
          width={tableWidth}
          pending={createLead.isPending}
          onCreate={(companyName, name, done) =>
            createLead.mutate(
              { companyName, name, kind: 'LEAD', additionalContacts: [] },
              { onSuccess: done, onError: (cause) => setError(cause) },
            )
          }
        />
      </div>

      {notesRow ? (
        <NotesModal
          salesLeadId={notesRow.id}
          title={`${salesLeadDisplayName(notesRow)} 타임라인`}
          onClose={() => setNotesRow(null)}
        />
      ) : null}
      <ConfirmDelete
        open={confirmingBulk}
        targetName={`리드·고객사 ${picked.length}건`}
        description={
          <ul className="list-disc pl-5 text-sm text-gray-700">
            {picked.slice(0, 10).map((row) => (
              <li key={row.id}>{salesLeadDisplayName(row)}</li>
            ))}
            {picked.length > 10 ? <li>외 {picked.length - 10}건</li> : null}
            <li>오공고 회원 연결도 함께 끊깁니다.</li>
          </ul>
        }
        isDeleting={removeMany.isPending}
        errorMessage={removeMany.isError ? serverErrorMessage(removeMany.error) : undefined}
        onConfirm={() =>
          removeMany.mutate(
            picked.map((row) => row.id),
            {
              onSuccess: () => {
                setSelected(new Set());
                setConfirmingBulk(false);
              },
            },
          )
        }
        onClose={() => {
          removeMany.reset();
          setConfirmingBulk(false);
        }}
      />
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
 * 고르기 체크박스. 노션처럼 평소에는 숨기고 행에 마우스를 올리거나 고른 행이 있을 때 보인다. 머리 칸은 일부만 골랐을 때
 * 가운데 줄(indeterminate)로 보인다.
 */
function SelectBox({
  label,
  checked,
  indeterminate = false,
  visible,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  visible: boolean;
  onChange: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label
      className={cn(
        'flex h-[34px] w-full cursor-pointer items-center justify-center transition-opacity',
        visible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
      )}
    >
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

/** 회사명 칸에 마우스를 올리면 오른쪽에 뜨는 `열기`·`⋯`. 노션처럼 `열기` 는 상세(모달)를 띄운다. */
function RowActions({ onOpen, onDelete }: { onOpen: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <span
      className={cn(
        'absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100',
        menu && 'opacity-100',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="h-6 rounded border border-gray-200 bg-white px-1.5 text-[11px] font-medium text-gray-600 shadow-sm hover:bg-gray-100"
      >
        열기
      </button>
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
          <MenuButton
            onClick={() => {
              setMenu(false);
              onOpen();
            }}
          >
            열기
          </MenuButton>
          <MenuButton
            tone="danger"
            onClick={() => {
              setMenu(false);
              onDelete();
            }}
          >
            삭제
          </MenuButton>
        </Popover>
      ) : null}
    </span>
  );
}

/**
 * 맨 아래 `+ 새로 만들기`. 서버가 회사명과 이름을 함께 받아야 행을 만들어서, 누르면 표 아래에 두 칸이 열린다. Enter 로 만들고
 * 칸은 열어 둬 이어서 더할 수 있다. 구분은 리드다.
 */
function NewRow({
  width,
  pending,
  onCreate,
}: {
  width: number;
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
        style={{ width }}
        className="block h-[34px] border-b border-gray-200 px-2 text-left text-sm text-gray-400 hover:bg-gray-50"
      >
        + 새로 만들기
      </button>
    );
  }
  const ready = companyName.trim() !== '' && name.trim() !== '';
  const input =
    'h-[26px] w-48 rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500';
  return (
    <form
      style={{ width }}
      className="flex items-center gap-2 border-b border-gray-200 px-2 py-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !pending) onCreate(companyName.trim(), name.trim(), reset);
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
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen(false);
        }}
        className="h-7 rounded px-2 text-xs text-gray-500 hover:bg-gray-100"
      >
        닫기
      </button>
    </form>
  );
}
