import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Callout } from '@ogonggo/ui';
import { type SalesBoardFilters, useSalesBoard } from '@/entities/sales-board/api/useSalesBoard';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { SalesLeadFormModal } from '@/features/sales-lead-form';
import { PageHeader } from '@/widgets/page-header';
import { SalesLeadDetailDialog } from '@/widgets/sales-lead-detail';
import { SalesLeadTable } from '@/widgets/sales-lead-table';
import { SalesLeadCsvImportModal } from './SalesLeadCsvImportModal';
import { UnlinkedMembersSection } from './UnlinkedMembersSection';

type SalesLeadKind = 'LEAD' | 'CUSTOMER';

/**
 * 리드·고객사 목록. 리드와 고객사는 한 표(`kind`)라 같은 화면을 구분만 달리해 쓴다. 한 행이 담당자 한 명이고 회사는 글자로만
 * 있다.
 *
 * 목록은 노션식 표(`widgets/sales-lead-table`)다(2026-12-09 사용자, 세일즈 보드의 목록 보기에서 옮김). 칸을 바로 고치고, 속성과
 * 행을 더하고 지우고, 필터·정렬·숨기기를 표에서 한다. 예전의 검색·단계·가입 드롭다운과 고객사 칩은 표의 필터로 합쳤다. 표는
 * 보드 카드를 이 탭의 구분으로 받아 쓴다.
 *
 * 행의 `열기` 는 상세 모달을 띄우고, 열린 행은 두 탭 모두 `?lead=<id>` 에 둬서 뒤로가기로 닫히고 새로고침해도 남는다.
 * CSV 가져오기는 두 탭에 다 있고, 연 탭의 구분이 가져오기 화면의 `가져올 구분` 기본값이다. 리드 탭에는 리드에 없는 비즈니스
 * 회원을 접힌 영역에서 골라 리드로 더하는 칸(`UnlinkedMembersSection`)이 있다.
 *
 * `embedded` 는 회원·리드·고객사 탭(`SalesAccountsPage`) 안에 그릴 때 준다. 탭이 제목을 대신하므로 제목만 빼고
 * 추가·가져오기 버튼은 남긴다.
 */
export function SalesLeadListPage({
  kind,
  embedded = false,
}: {
  kind: SalesLeadKind;
  embedded?: boolean;
}) {
  const isCustomer = kind === 'CUSTOMER';
  const kindLabel = isCustomer ? '고객사' : '리드';
  const [searchParams, setSearchParams] = useSearchParams();
  /** 상세를 여닫는다. 다른 주소 값은 그대로 둔다. */
  const setOpenLead = (salesLeadId: number | null) => {
    const next = new URLSearchParams(window.location.search);
    if (salesLeadId) next.set('lead', String(salesLeadId));
    else next.delete('lead');
    setSearchParams(next);
  };
  const [isAdding, setIsAdding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const openLeadId = Number(searchParams.get('lead'));
  const { data: board, isPending, isError } = useSalesBoard({ ...ALL_BOARD_CARDS, kind });
  const today = todayInSeoul();

  return (
    <>
      <PageHeader
        title={embedded ? undefined : kindLabel}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setIsImporting(true)}>
              CSV 가져오기
            </Button>
            <Button onClick={() => setIsAdding(true)}>+ {kindLabel} 추가</Button>
          </div>
        }
      />

      {isCustomer ? null : <UnlinkedMembersSection onOpenLead={setOpenLead} />}

      {isError ? (
        <Callout tone="error">목록을 불러오지 못했습니다.</Callout>
      ) : isPending ? (
        <p className="py-10 text-center text-sm text-gray-400">불러오는 중</p>
      ) : (
        <SalesLeadTable kind={kind} leads={board?.cards ?? []} today={today} onOpen={setOpenLead} />
      )}

      {Number.isInteger(openLeadId) && openLeadId > 0 ? (
        <SalesLeadDetailDialog
          salesLeadId={openLeadId}
          onClose={() => setOpenLead(null)}
          onOpenLead={setOpenLead}
        />
      ) : null}
      {isAdding ? (
        // 탭의 구분으로 채워 연다. 고객사 탭에서 추가하면 고객사가 된다.
        <SalesLeadFormModal
          initialValues={{ kind }}
          onClose={() => setIsAdding(false)}
          onSaved={setOpenLead}
        />
      ) : null}
      {isImporting ? (
        <SalesLeadCsvImportModal defaultKind={kind} onClose={() => setIsImporting(false)} />
      ) : null}
    </>
  );
}

/** 구분 말고는 조건 없는 보드 카드. 노션식 표의 필터가 화면에서 거른다. */
const ALL_BOARD_CARDS: SalesBoardFilters = {
  kind: '',
  stageOptionId: '',
  sourceOptionId: '',
  categoryOptionId: '',
  managerUserId: '',
  quarter: '',
  keyword: '',
};
