import { useState, type ReactNode } from 'react';
import { Button, cn } from '@ogonggo/ui';
import {
  useChangeSalesLeadStageById,
  useCreateSalesLead,
  useDeleteSalesLead,
  useDeleteSalesLeads,
  MAX_SALES_LEADS_PER_BULK,
  MAX_SALES_LEADS_PER_DELETE,
  useReplaceSalesLeadFromDetail,
  useSalesManagerOptions,
} from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDealStatusLabel, salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useSalesDealOptions, useSalesDeals } from '@/entities/sales-deal/api/useSalesDeals';
import { type SalesDeal, stageName } from '@/entities/sales-deal/model/types';
import {
  type NoteDealFields,
  noteSalesDealId,
  noteSalesDealName,
} from '@/entities/sales-timeline/model/deal';
import { useCreateSalesOption } from '@/entities/sales-option/api/useSalesOptionMutations';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageEditor } from '@/entities/sales-option/ui/SalesStageEditor';
import {
  type TableDocumentEditor,
  useSalesTableEditor,
  useUpdateCustomFields,
} from '@/entities/sales-table/api/useSalesTable';
import type { PropertyOption } from '@/entities/sales-table/model/types';
import type { CellValue } from '@/entities/sales-table/model/value';
import { OptionChip } from '@/entities/sales-table/ui/PropertyCell';
import {
  isDealChangeNote,
  salesTimelineNoteTypeLabel,
} from '@/entities/sales-timeline/model/labels';
import { toReplaceRequest, valuesFrom, type SalesLeadFormValues } from '@/features/sales-lead-form';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { PropertyTable } from '@/widgets/property-table';
import { type BoardLead, nextActionState, shortDate } from '@/entities/sales-board/model/board';
import {
  TITLE_KEY,
  applyView,
  builtInColumns,
  customColumns,
  orderColumns,
  viewOfKind,
  withKindView,
  type LeadColumn,
} from '../model/table';
import {
  ACTIVE_DEALS_KEY,
  PAID_DEALS_KEY,
  REVENUE_COUNT_KEY,
  REVENUE_LAST_DATE_KEY,
  REVENUE_MONEY_KEYS,
  dealsOf,
  revenueColumns,
  rollupDeals,
} from '../model/revenue';
import { BulkChangeModal } from './BulkChangeModal';
import { NotesModal } from './NotesModal';

/**
 * 리드·고객사 노션식 표(2026-12-08 사용자 요청). 회원·리드·고객사 페이지의 리드 탭과 고객사 탭이 쓴다(2026-12-09 사용자, 세일즈
 * 보드의 목록 보기에서 옮김). `kind` 가 탭의 구분이라 그 구분의 보드 카드만 받고, 새 행도 그 구분으로 만든다. 구분 칸은 없다.
 * 사용자 컬럼과 뷰 설정은 두 탭이 같은 표 문서를 쓰고, 칸 숨김·켬만 탭마다 따로 저장한다(2026-12-17 사용자, `viewOfKind`).
 * 칸반과 같은 보드 카드를 표로 보고 그 자리에서 고친다. 표 자체(칸 편집, 폭, 고르기 삭제, 뷰 막대)는 딜 표와 함께 쓰는
 * `widgets/property-table` 이고, 여기는 리드 칸을 어떻게 그리고 저장하는지 정한다.
 *
 * - 회사명 칸의 `열기` 는 상세 모달을 띄운다. 맨 아래 `+ 새로 만들기` 로 행을 더한다.
 * - 고른 행 막대의 `값 바꾸기` 로 고른 행 모두의 단계·구분·담당자·카테고리·사용자 열을 한 값으로 바꾼다(2026-12-17 사용자,
 *   `BulkChangeModal`). 한 번에 500건까지다.
 * - 기본 컬럼 중 회사명·이름·직함·카테고리·담당자는 리드 수정(PUT, 상세를 새로 읽어 그 칸만 바꿈)으로 저장한다. 단계는 단계
 *   바꾸기(`PATCH .../stage`)로 저장하고, 서버가 그 리드 타임라인에 상태변경 메모를 남긴다. 비울 수 없다. 구분은
 *   상세 모달에서 바꾼다. 카테고리 선택 창에서 새 이름을 적으면 세일즈 옵션을 만들어 바로 고른다. 최근 상황·다음 예정은 누르면
 *   타임라인 모달이 떠 메모를 고친다. 그 밖에 메모·계약에서 계산되는 칸은 읽기만 하고 옅은 회색으로 둔다.
 * - 단계 선택지(영업 단계)는 단계 컬럼 메뉴에서 더하고, 이름·순서를 바꾸고, 지운다(`SalesStageEditor`, 2026-12-17 사용자).
 * - 사용자 컬럼 값은 행마다 JSON(`customFields`)이고, 컬럼 정의와 뷰(순서·숨김·정렬·필터·폭)는 표 문서 하나로 저장되어 팀
 *   모두에게 같게 보인다. 상세 모달의 속성 줄도 같은 값이다.
 *
 * - 매출 칸(총 결제 금액, 진행했던 딜, 진행 중인 딜, 미결제 금액, 딜 수, 회사 매출 합계, 마지막 매출일)은 그 행에 붙은 딜에서
 *   온 읽기 전용 칸이라 기본으로 숨기고 숨기기 메뉴에서 켠다(`model/revenue`). 진행했던·진행 중인 딜은 건수 아래 딜 이름을 두
 *   줄까지 보이고(진행 중은 단계 이름 함께) 마우스를 올리면 전체가 보인다.
 *
 * 표 문서와 사용자 정의 값 API 는 아직 백엔드에 없어 목으로만 돈다(`entities/sales-table`). 필터·정렬은 받은 카드에 화면에서 건다.
 */
export function SalesLeadTable({
  kind,
  leads,
  today,
  onOpen,
}: {
  kind: 'LEAD' | 'CUSTOMER';
  leads: BoardLead[];
  today: string;
  onOpen: (salesLeadId: number) => void;
}) {
  const kindLabel = kind === 'CUSTOMER' ? '고객사' : '리드';
  const [error, setError] = useState<unknown>(null);
  const tableDocument = useSalesTableEditor(setError);
  // 숨김·켬은 탭마다 따로다(2026-12-17 사용자). 표와 숨기기 메뉴는 이 탭의 뷰를 보고, 저장은 이 탭 숨김만 바꾼다.
  const editor: TableDocumentEditor = {
    ...tableDocument,
    table: { ...tableDocument.table, view: viewOfKind(tableDocument.table.view, kind) },
    saveView: (next) => tableDocument.saveView(withKindView(tableDocument.table.view, kind, next)),
  };
  const { table } = editor;
  const stages = useSalesOptions('STAGE').data ?? [];
  const categories = useSalesOptions('CATEGORY').data ?? [];
  const { data: managers } = useSalesManagerOptions();
  const updateCustom = useUpdateCustomFields();
  const { data: deals = [] } = useSalesDeals();
  const { options: dealOptions } = useSalesDealOptions();
  const replace = useReplaceSalesLeadFromDetail();
  const changeStage = useChangeSalesLeadStageById();
  const createLead = useCreateSalesLead();
  const createOption = useCreateSalesOption();
  const remove = useDeleteSalesLead();
  const removeMany = useDeleteSalesLeads();
  const [notesRow, setNotesRow] = useState<BoardLead | null>(null);
  // `값 바꾸기` 창의 대상. 구분을 바꾸면 행이 이 탭에서 빠지므로 막대가 아니라 여기서 창을 띄운다.
  const [bulk, setBulk] = useState<{ rows: BoardLead[]; clearSelection: () => void } | null>(null);

  const { properties, view } = table;
  const rollups = rollupDeals(deals);
  const columns = orderColumns<LeadColumn>(
    [
      ...builtInColumns({
        stages: stages.map((option) => ({ id: String(option.id), name: option.name })),
        categories: categories.map((option) => ({ id: String(option.id), name: option.name })),
        managers: (managers ?? []).map((option) => ({ id: option.value, name: option.label })),
      }),
      ...customColumns(properties),
      ...revenueColumns(rollups),
    ],
    view,
  );
  const rows = applyView(leads, columns, view);
  const saving =
    replace.isPending || changeStage.isPending || updateCustom.isPending || createOption.isPending;
  const onError = { onError: (cause: unknown) => setError(cause) };

  const replaceField = (row: BoardLead, field: keyof SalesLeadFormValues, value: string) =>
    replace.mutate(
      {
        salesLeadId: row.id,
        toBody: (detail) => toReplaceRequest({ ...valuesFrom(detail), [field]: value }),
      },
      onError,
    );

  const saveCell = (row: BoardLead, column: LeadColumn, value: CellValue) => {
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
      case 'stage':
        if (!textValue) {
          setError(new Error('단계는 비울 수 없어요.'));
          return;
        }
        changeStage.mutate({ salesLeadId: row.id, stageOptionId: Number(textValue) }, onError);
        return;
      case 'category':
        replaceField(row, 'categoryOptionId', textValue);
        return;
      case 'manager':
        replaceField(row, 'managerUserId', textValue);
        return;
    }
  };

  /**
   * 선택 창의 `만들기`. 사용자 컬럼은 표 문서에 선택지를 더하고, 카테고리는 세일즈 옵션을 서버에 만든다. 담당자는
   * 정해진 값이라 만들지 않는다.
   */
  const optionCreator = (
    column: LeadColumn,
  ): ((name: string) => Promise<PropertyOption> | PropertyOption) | undefined => {
    if (!column.builtIn) return (name) => editor.createOption(column.key, name);
    if (column.key !== 'category') return undefined;
    return async (name) => {
      const created = await createOption.mutateAsync({ kind: 'CATEGORY', name });
      if (!created) throw new Error('옵션을 만들지 못했습니다.');
      return { id: String(created.id), name: created.name };
    };
  };

  /** 기본 컬럼 중 값만 보이면 부족한 칸의 모양. 나머지는 타입대로 그린다. */
  const displayOf = (row: BoardLead, column: LeadColumn): ReactNode => {
    switch (column.key) {
      case 'stage':
        // 딜 표 단계 칸처럼 태그로 보인다(2026-12-17 사용자). 선택지를 아직 못 받아도 행의 단계 이름으로 그린다.
        return (
          <OptionChip
            option={{ id: String(row.stage.id), name: row.stage.name }}
            options={column.options ?? []}
          />
        );
      case 'category':
        return row.category ? <ClampText text={row.category.name} /> : null;
      case 'manager':
        return row.manager ? <ClampText text={row.manager.name} /> : null;
      case 'latestNote':
        return row.latestNote ? (
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-gray-400">
              {isDealChangeNote(row.latestNote.type)
                ? shortDate(row.latestNote.date)
                : `${salesTimelineNoteTypeLabel(row.latestNote.type)} · ${shortDate(row.latestNote.date)}`}
            </span>
            <NoteDealTag note={row.latestNote} deals={deals} />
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
            <NoteDealTag note={row.scheduledNote} deals={deals} />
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
            <ClampText text={contract.contractName} />
            <span className="text-xs text-gray-400">
              {salesLeadDealStatusLabel(contract.status)} · {amount}
            </span>
          </span>
        );
      }
      case 'memberLinked':
        return row.memberLinked ? '연결' : null;
      case REVENUE_COUNT_KEY: {
        const count = column.value(row);
        return typeof count === 'number' ? (
          <span className="block text-right whitespace-nowrap">{formatCount(count)}건</span>
        ) : null;
      }
      case PAID_DEALS_KEY:
      case ACTIVE_DEALS_KEY: {
        const list = dealsOf(rollups, row, column.key);
        if (list.length === 0) return null;
        const names = list
          .map((deal) =>
            column.key === ACTIVE_DEALS_KEY
              ? `${deal.name}(${stageName(dealOptions, deal.stageId)})`
              : deal.name,
          )
          .join(', ');
        return (
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-gray-400">{formatCount(list.length)}건</span>
            <ClampText text={names} />
          </span>
        );
      }
      case REVENUE_LAST_DATE_KEY: {
        const date = column.value(row);
        return typeof date === 'string' ? shortDate(date) : null;
      }
      default: {
        if (!REVENUE_MONEY_KEYS.includes(column.key)) return undefined;
        const amount = column.value(row);
        return typeof amount === 'number' ? (
          <span className="block text-right whitespace-nowrap [font-variant-numeric:tabular-nums]">
            {formatCount(amount)}원
          </span>
        ) : null;
      }
    }
  };

  return (
    <>
      <PropertyTable
        rows={rows}
        totalCount={leads.length}
        columns={columns}
        editor={editor}
        titleKey={TITLE_KEY}
        defaultOrderHint="정렬이 없으면 다음 예정일이 가까운 순이에요."
        saving={saving}
        error={error}
        onClearError={() => setError(null)}
        emptyText={`조건에 맞는 ${kindLabel}가 없습니다.`}
        rowLabel={salesLeadDisplayName}
        display={displayOf}
        renderCell={(row, column) =>
          column.opensNotes ? (
            <button
              type="button"
              title="눌러서 타임라인 메모 고치기"
              onClick={() => setNotesRow(row)}
              className="block min-h-[34px] w-full px-2 py-[7px] text-left text-sm hover:bg-gray-100/70"
            >
              {displayOf(row, column)}
            </button>
          ) : undefined
        }
        onSaveCell={saveCell}
        optionCreator={optionCreator}
        columnSettings={(column) => (column.key === 'stage' ? <SalesStageEditor /> : undefined)}
        onOpen={(row) => onOpen(row.id)}
        deletion={{
          noun: kindLabel,
          note: '오공고 회원 연결도 함께 끊깁니다.',
          max: MAX_SALES_LEADS_PER_DELETE,
          one: (row) => remove.mutateAsync(row.id),
          many: (picked) => removeMany.mutateAsync(picked.map((row) => row.id)),
        }}
        bulkActions={(picked, clearSelection) => (
          <button
            type="button"
            onClick={() => setBulk({ rows: picked, clearSelection })}
            disabled={picked.length > MAX_SALES_LEADS_PER_BULK}
            title={
              picked.length > MAX_SALES_LEADS_PER_BULK
                ? `한 번에 ${MAX_SALES_LEADS_PER_BULK}건까지 바꿀 수 있어요.`
                : undefined
            }
            className="rounded px-2 py-0.5 text-blue-700 hover:bg-white disabled:opacity-40"
          >
            값 바꾸기
          </button>
        )}
        footer={(width) => (
          <NewRow
            width={width}
            pending={createLead.isPending}
            onCreate={(companyName, name, done) =>
              createLead.mutate(
                { companyName, name, kind, additionalContacts: [] },
                { onSuccess: done, onError: (cause) => setError(cause) },
              )
            }
          />
        )}
      />
      {bulk ? (
        <BulkChangeModal
          rows={bulk.rows}
          columns={columns}
          noun={kindLabel}
          optionCreator={optionCreator}
          onClose={(ran) => {
            if (ran) bulk.clearSelection();
            setBulk(null);
          }}
        />
      ) : null}
      {notesRow ? (
        <NotesModal
          salesLeadId={notesRow.id}
          title={`${salesLeadDisplayName(notesRow)} 타임라인`}
          onClose={() => setNotesRow(null)}
        />
      ) : null}
    </>
  );
}

/**
 * 최근 상황·다음 예정 칸의 딜 태그(2026-12-09 사용자). 메모에 딜이 붙어 있으면 `딜 · 이름` 을, 지운 딜이면 메모에 남은 이름으로
 * `지운 딜` 을 보인다. 딜 목록이 아직 없으면 지운 딜로 단정하지 않는다. 칸을 누르면 타임라인 창이 뜨므로 태그는 누르지 않는다.
 */
function NoteDealTag({ note, deals }: { note: NoteDealFields; deals: SalesDeal[] }) {
  const salesDealId = noteSalesDealId(note);
  if (salesDealId == null) return null;
  const saved = noteSalesDealName(note);
  const deal = deals.find((item) => item.id === salesDealId);
  const label =
    deal || deals.length === 0
      ? `딜 · ${deal?.name ?? saved ?? salesDealId}`
      : `지운 딜${saved ? ` · ${saved}` : ''}`;
  return (
    <span
      title={label}
      className={cn(
        'max-w-full self-start truncate rounded px-1.5 py-0.5 text-[11px] font-medium',
        deal ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500',
      )}
    >
      {label}
    </span>
  );
}

/**
 * 맨 아래 `+ 새로 만들기`. 서버가 회사명과 이름을 함께 받아야 행을 만들어서, 누르면 표 아래에 두 칸이 열린다. Enter 로 만들고
 * 칸은 열어 둬 이어서 더할 수 있다. 구분은 표의 구분(탭)이다.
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
