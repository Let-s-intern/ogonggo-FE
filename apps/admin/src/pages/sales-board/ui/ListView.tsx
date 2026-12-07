import { DataTable, cn, type DataTableColumn } from '@ogonggo/ui';
import { SalesLeadMemberStatusBadge } from '@/entities/sales-lead/model/labels';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import { type BoardLead, nextActionState, shortDate, sortByNextAction } from '../model/board';

/**
 * 목록 보기. 칸반과 같은 리드를 표로 본다. 기본 순서는 다음 액션일이 가까운 순이라 오늘 할 일이 맨 위에 온다.
 *
 * 합의한 칸 중 `최근 상황`(가장 최근 컨택 기록 내용)은 목록 응답에 기록이 없어 아직 못 넣었다 — 백엔드가 목록 항목에 마지막
 * 기록 내용을 주면 더한다. `담당자`(오공고 담당 관리자)도 백엔드에 없다.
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
              row.nextScheduledNote ? shortDate(row.nextScheduledNote.date) : null,
              row.nextScheduledNote?.content,
            ]
              .filter(Boolean)
              .join(' ')}
            {state === 'overdue' ? ' · 지남' : state === 'today' ? ' · 오늘' : ''}
          </span>
        );
      },
    },
    {
      key: 'memberStatus',
      header: '오공고 가입',
      width: 'w-36',
      render: (row) => <SalesLeadMemberStatusBadge value={row.memberStatus} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={sortByNextAction(leads)}
      rowKey={(row) => row.id}
      onRowClick={(row) => onOpen(row.id)}
      emptyMessage="조건에 맞는 리드가 없습니다."
    />
  );
}
