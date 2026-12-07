import { DataTable, cn, type DataTableColumn } from '@ogonggo/ui';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import { type BoardLead, nextActionState, shortDate, sortByNextAction } from '../model/board';

/**
 * 목록 보기. 칸반과 같은 보드 카드(리드·고객사)를 표로 본다. 기본 순서는 다음 액션일이 가까운 순이라 오늘 할 일이 맨 위에 온다.
 * 리드와 고객사가 한 표에 섞이므로 고객사 행에는 칸반 카드처럼 `고객사` 글자를 붙인다.
 *
 * 합의한 칸 중 `최근 상황`·`담당자` 는 보드 카드 응답(`latestNote`, `manager`)에 있지만 아직 넣지 않았다. 목록 보기에 열을
 * 늘리는 일은 별도 FE 작업으로 하기로 했다(PRD `prd-sales-editable-options.md` 비목표).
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
  const stages = useSalesOptions('STAGE').data ?? [];
  const columns: DataTableColumn<BoardLead>[] = [
    {
      key: 'name',
      header: '회사 - 이름',
      render: (row) => (
        <div className="flex flex-col">
          <span className="text-gray-900">
            {row.kind === 'CUSTOMER' ? (
              <span className="mr-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">
                고객사
              </span>
            ) : null}
            {row.companyName}
            {row.name ? (
              <>
                {' - '}
                <b className="font-semibold">{row.name}</b>
              </>
            ) : null}
          </span>
          {row.title ? <span className="text-xs text-gray-500">{row.title}</span> : null}
        </div>
      ),
    },
    {
      key: 'stage',
      header: '단계',
      width: 'w-32',
      render: (row) => <SalesStageBadge stage={row.stage} stages={stages} />,
    },
    {
      key: 'source',
      header: '출처',
      width: 'w-32',
      render: (row) => row.source?.name ?? '-',
    },
    {
      key: 'lastContactedDate',
      header: '마지막 컨택',
      width: 'w-28',
      render: (row) => (row.lastContactedDate ? shortDate(row.lastContactedDate) : '-'),
    },
    {
      key: 'nextAction',
      header: '다음 예정',
      render: (row) => {
        const state = nextActionState(row, today);
        if (state === 'none') return <span className="text-gray-400">-</span>;
        return (
          <span
            className={cn(
              state === 'overdue' && 'font-semibold text-red-600',
              state === 'today' && 'font-semibold text-orange-700',
            )}
          >
            {[
              row.scheduledNote ? shortDate(row.scheduledNote.date) : null,
              row.scheduledNote?.content,
            ]
              .filter(Boolean)
              .join(' ')}
            {state === 'overdue' ? ' · 지남' : state === 'today' ? ' · 오늘' : ''}
          </span>
        );
      },
    },
    {
      key: 'memberLinked',
      header: '오공고 가입',
      width: 'w-36',
      // 보드 카드는 회원 연결 여부만 준다. 후보는 상세에서 본다.
      render: (row) => (row.memberLinked ? '연결' : '-'),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={sortByNextAction(leads)}
      rowKey={(row) => row.id}
      onRowClick={(row) => onOpen(row.id)}
      emptyMessage="조건에 맞는 리드·고객사가 없습니다."
    />
  );
}
