import { DataTable, cn, type DataTableColumn } from '@ogonggo/ui';
import {
  salesLeadCategoryLabel,
  salesLeadDealStatusLabel,
  salesLeadDisplayName,
  salesLeadKindLabel,
} from '@/entities/sales-lead/model/labels';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { SalesStageBadge } from '@/entities/sales-option/ui/SalesStageBadge';
import { salesTimelineNoteTypeLabel } from '@/entities/sales-timeline/model/labels';
import { formatCount } from '@/shared/lib/format';
import { ClampText } from '@/shared/ui/ClampText';
import {
  type BoardLead,
  daysBetween,
  nextActionState,
  shortDate,
  sortByNextAction,
} from '../model/board';

/**
 * 목록 보기. 칸반과 같은 보드 카드(리드·고객사)를 표로 본다. 기본 순서는 다음 액션일이 가까운 순이라 오늘 할 일이 맨 위에 온다.
 *
 * 상세를 열지 않아도 될 만큼 카드 응답의 값을 모두 열로 보인다(최근 상황, 다음 예정, 컨택 수, 대표 계약까지). 열이 많아 표가
 * 가로로 스크롤하고 `회사 - 이름` 열은 왼쪽에 고정한다. 긴 글은 두 줄로 자르고 마우스를 올리면 전체가 보인다.
 *
 * 없는 값은 서버가 `null` 로 준다(생성 타입은 `undefined` 만 적는다). 칸마다 둘 다 없음으로 보고 `-` 를 쓴다.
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
        <div className="flex w-56 flex-col gap-0.5">
          {/* 회사명은 보통 굵기, 사람 이름은 칸반 카드처럼 굵게(2026-12-07 사용자 요청). */}
          <span
            title={salesLeadDisplayName(row)}
            className="line-clamp-2 font-normal break-words text-gray-900"
          >
            {row.companyName}
            {row.name ? (
              <>
                {' - '}
                <b className="font-bold">{row.name}</b>
              </>
            ) : null}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-gray-500">
            {/* 리드와 고객사가 한 표에 섞이므로 구분을 배지로 붙인다. */}
            <span
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold',
                row.kind === 'CUSTOMER' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600',
              )}
            >
              {salesLeadKindLabel(row.kind)}
            </span>
            {row.title ? (
              <span title={row.title} className="truncate">
                {row.title}
              </span>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      key: 'stage',
      header: '단계',
      render: (row) => {
        const days = daysBetween(row.stageEnteredDate, today);
        return (
          <div className="flex flex-col items-start gap-1">
            <SalesStageBadge stage={row.stage} stages={stages} />
            <span
              title={`${row.stageEnteredDate} 부터 이 단계`}
              className="text-xs whitespace-nowrap text-gray-500"
            >
              {days > 0 ? `${days}일째` : '오늘부터'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'source',
      header: '첫 연락 수단',
      render: (row) => <ClampText text={row.source?.name} className="w-28" />,
    },
    {
      key: 'manager',
      header: '담당자',
      render: (row) => <ClampText text={row.manager?.name} className="w-24" />,
    },
    {
      key: 'category',
      header: '카테고리',
      render: (row) => (
        <span className="whitespace-nowrap">{salesLeadCategoryLabel(row.category)}</span>
      ),
    },
    {
      key: 'latestNote',
      header: '최근 상황',
      render: (row) =>
        row.latestNote ? (
          <div className="flex w-64 flex-col gap-0.5">
            <span className="text-xs text-gray-500">
              {salesTimelineNoteTypeLabel(row.latestNote.type)} · {shortDate(row.latestNote.date)}
            </span>
            {row.latestNote.content ? <ClampText text={row.latestNote.content} /> : null}
          </div>
        ) : (
          '-'
        ),
    },
    {
      key: 'nextAction',
      header: '다음 예정',
      render: (row) => {
        const state = nextActionState(row, today);
        if (state === 'none' || !row.scheduledNote) return '-';
        return (
          <div
            className={cn(
              'flex w-56 flex-col gap-0.5',
              state === 'overdue' && 'font-semibold text-red-600',
              state === 'today' && 'font-semibold text-orange-700',
            )}
          >
            <span className="text-xs">
              {shortDate(row.scheduledNote.date)}
              {state === 'overdue' ? ' · 지남' : state === 'today' ? ' · 오늘' : ''}
            </span>
            {row.scheduledNote.content ? <ClampText text={row.scheduledNote.content} /> : null}
          </div>
        );
      },
    },
    {
      key: 'recordCount',
      header: '컨택 기록',
      align: 'right',
      render: (row) => <span className="whitespace-nowrap">{formatCount(row.recordCount)}회</span>,
    },
    {
      key: 'lastContactedDate',
      header: '마지막 컨택',
      render: (row) => (row.lastContactedDate ? shortDate(row.lastContactedDate) : '-'),
    },
    {
      key: 'contract',
      header: '대표 계약',
      render: (row) => {
        const { contract } = row;
        if (!contract) return '-';
        const amount =
          contract.amount == null
            ? '금액 없음'
            : `${formatCount(contract.amount)}원 ${contract.amountConfirmed ? '확정' : '예산'}`;
        const period = contract.startDate
          ? `${shortDate(contract.startDate)} ~ ${contract.endDate ? shortDate(contract.endDate) : ''}`
          : '기간 미정';
        return (
          <div className="flex w-64 flex-col gap-0.5">
            <ClampText text={contract.recruitmentTitle} />
            <span className="text-xs text-gray-500">
              {salesLeadDealStatusLabel(contract.status)} · {amount}
            </span>
            <span className="text-xs text-gray-500">
              {period} ·{' '}
              {contract.productCount > 0
                ? `상품 ${contract.productCount}개 중 ${contract.endedProductCount}개 끝남`
                : '상품 없음'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'memberLinked',
      header: '오공고 가입',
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
      wide
    />
  );
}
