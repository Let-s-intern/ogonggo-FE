import { useRef, useState, type ReactNode } from 'react';
import { Button, cn } from '@ogonggo/ui';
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
import {
  useSalesRevenueOptions,
  useSalesRevenues,
} from '@/entities/sales-revenue/api/useSalesRevenues';
import { useCreateSalesOption } from '@/entities/sales-option/api/useSalesOptionMutations';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import {
  useSalesTableEditor,
  useUpdateCustomFields,
} from '@/entities/sales-table/api/useSalesTable';
import type { PropertyOption } from '@/entities/sales-table/model/types';
import type { CellValue } from '@/entities/sales-table/model/value';
import { salesTimelineNoteTypeLabel } from '@/entities/sales-timeline/model/labels';
import { toReplaceRequest, valuesFrom, type SalesLeadFormValues } from '@/features/sales-lead-form';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import { PropertyTable } from '@/widgets/property-table';
import { type BoardLead, daysBetween, nextActionState, shortDate } from '../model/board';
import {
  TITLE_KEY,
  applyView,
  builtInColumns,
  customColumns,
  orderColumns,
  type LeadColumn,
} from '../model/table';
import {
  REVENUE_COUNT_KEY,
  REVENUE_LAST_START_KEY,
  REVENUE_MONEY_KEYS,
  revenueColumns,
} from '../model/revenue';
import { NotesModal } from './table/NotesModal';

/**
 * 목록 보기(노션식 표, 2026-12-08 사용자 요청). 칸반과 같은 보드 카드를 표로 보고 그 자리에서 고친다. 표 자체(칸 편집, 폭,
 * 고르기 삭제, 뷰 막대)는 매출 표와 함께 쓰는 `widgets/property-table` 이고, 여기는 리드 칸을 어떻게 그리고 저장하는지 정한다.
 *
 * - 회사명 칸의 `열기` 는 상세 모달을 띄운다. 맨 아래 `+ 새로 만들기` 로 행을 더한다.
 * - 기본 컬럼 중 회사명·이름·직함·카테고리·담당자는 리드 수정(PUT, 상세를 새로 읽어 그 칸만 바꿈), 단계는 보드의 칸 옮기기,
 *   구분은 구분 바꾸기로 저장한다. 단계·카테고리 선택 창에서 새 이름을 적으면 세일즈 옵션을 만들어 바로 고른다. 최근 상황·
 *   다음 예정은 누르면 타임라인 모달이 떠 메모를 고친다. 그 밖에 메모·계약에서 계산되는 칸은 읽기만 하고 옅은 회색으로 둔다.
 * - 사용자 컬럼 값은 행마다 JSON(`customFields`)이고, 컬럼 정의와 뷰(순서·숨김·정렬·필터·폭)는 표 문서 하나로 저장되어 팀
 *   모두에게 같게 보인다. 상세 모달의 속성 줄도 같은 값이다.
 *
 * - 매출 칸(매출 합계, 진행 중 금액, 매출 기록 수, 회사 매출 합계, 마지막 매출 시작일)은 매출 표에서 온 읽기 전용 칸이라 기본으로
 *   숨기고 숨기기 메뉴에서 켠다(`model/revenue`).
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
  const { data: revenues = [] } = useSalesRevenues();
  const { options: revenueOptions } = useSalesRevenueOptions();
  const replace = useReplaceSalesLeadFromDetail();
  const move = useMoveSalesBoardCard();
  const changeKind = useChangeSalesLeadKindById();
  const createLead = useCreateSalesLead();
  const createOption = useCreateSalesOption();
  const remove = useDeleteSalesLead();
  const removeMany = useDeleteSalesLeads();
  const [notesRow, setNotesRow] = useState<BoardLead | null>(null);
  // 선택 창에서 방금 만든 단계. 옵션 목록이 다시 읽히기 전에 고르면 이름을 여기서 찾는다.
  const createdStages = useRef(new Map<string, string>());

  const { properties, view } = table;
  const columns = orderColumns<LeadColumn>(
    [
      ...builtInColumns({
        kinds: SALES_LEAD_KIND_OPTIONS.map((option) => ({ id: option.value, name: option.label })),
        stages: stages.map((option) => ({ id: String(option.id), name: option.name })),
        categories: categories.map((option) => ({ id: String(option.id), name: option.name })),
        managers: (managers ?? []).map((option) => ({ id: option.value, name: option.label })),
      }),
      ...customColumns(properties),
      ...revenueColumns(revenues, revenueOptions),
    ],
    view,
  );
  const rows = applyView(leads, columns, view);
  const saving =
    replace.isPending ||
    move.isPending ||
    changeKind.isPending ||
    updateCustom.isPending ||
    createOption.isPending;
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
    column: LeadColumn,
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
  const displayOf = (row: BoardLead, column: LeadColumn): ReactNode => {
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
      case REVENUE_COUNT_KEY: {
        const count = column.value(row);
        return typeof count === 'number' ? (
          <span className="block text-right whitespace-nowrap">{formatCount(count)}건</span>
        ) : null;
      }
      case REVENUE_LAST_START_KEY: {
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
        emptyText="조건에 맞는 리드·고객사가 없습니다."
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
        onOpen={(row) => onOpen(row.id)}
        deletion={{
          noun: '리드·고객사',
          note: '오공고 회원 연결도 함께 끊깁니다.',
          max: MAX_SALES_LEADS_PER_DELETE,
          one: (row) => remove.mutateAsync(row.id),
          many: (picked) => removeMany.mutateAsync(picked.map((row) => row.id)),
        }}
        footer={(width) => (
          <NewRow
            width={width}
            pending={createLead.isPending}
            onCreate={(companyName, name, done) =>
              createLead.mutate(
                { companyName, name, kind: 'LEAD', additionalContacts: [] },
                { onSuccess: done, onError: (cause) => setError(cause) },
              )
            }
          />
        )}
      />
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
